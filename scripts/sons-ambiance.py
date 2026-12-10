#!/usr/bin/env python3
"""Fabrique les sons d'ambiance du Hub (vr/hub/sons/).

Ces sons ne sont pas des enregistrements : ils sont calculés ici, à partir de
bruit et de sinusoïdes. Ils sont donc à nous, sans droits de tiers, et placés
sous licence CC0 (voir vr/hub/sons/LICENCES.md).

Chaque son est une boucle parfaite : tout est calculé « en cercle » (spectres
par transformée de Fourier, événements qui reviennent au début quand ils
dépassent la fin), si bien que la fin raccorde exactement avec le début.

Usage : python3 scripts/sons-ambiance.py   (demande numpy et ffmpeg)
Le hasard est fixé : relancer le script redonne les mêmes sons.
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
SORTIE = os.path.join(os.path.dirname(__file__), '..', 'vr', 'hub', 'sons')


# ---------------------------------------------------------------------------
# Outils : tout est périodique sur N échantillons.
# ---------------------------------------------------------------------------

def bruit(rng, n, forme):
    """Bruit dont le spectre suit forme(f) (amplitude), périodique sur n."""
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = (rng.normal(size=f.size) + 1j * rng.normal(size=f.size)) * forme(np.maximum(f, 1.0))
    spec[0] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.std(x) + 1e-12)


def bande(centre, largeur_oct, pente=0.0):
    """Forme de spectre : bosse gaussienne en octaves autour de centre (Hz)."""
    def forme(f):
        o = np.log2(f / centre)
        return np.exp(-0.5 * (o / largeur_oct) ** 2) * (f / centre) ** pente
    return forme


def rose(f):
    return 1 / np.sqrt(f)


def brun(f):
    return 1 / f


def passe_bas(fc, ordre=2):
    return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * ordre))


def passe_haut(fc, ordre=2):
    return lambda f: 1 / np.sqrt(1 + (fc / f) ** (2 * ordre))


def produit(*formes):
    def forme(f):
        r = np.ones_like(f)
        for g in formes:
            r = r * g(f)
        return r
    return forme


def lent(rng, n, cycles_max, profondeur=1.0):
    """Enveloppe lente et irrégulière dans [0, 1], périodique sur n."""
    spec = np.zeros(n // 2 + 1, complex)
    k = np.arange(1, cycles_max + 1)
    spec[1:cycles_max + 1] = (rng.normal(size=k.size) + 1j * rng.normal(size=k.size)) / k ** 0.5
    e = np.fft.irfft(spec, n)
    e = (e - e.min()) / (e.max() - e.min() + 1e-12)
    return 1 - profondeur + profondeur * e


def filtrer(x, forme):
    """Filtre circulaire (dans le domaine des fréquences)."""
    f = np.fft.rfftfreq(x.size, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * forme(np.maximum(f, 1.0)), x.size)


def reverb(x, duree, rng, clair=0.3, coupure=4000):
    """Réverbération circulaire : convolution par une queue de bruit décroissante."""
    m = int(duree * SR)
    t = np.arange(m) / SR
    queue = rng.normal(size=m) * np.exp(-6.9 * t / duree)
    queue = filtrer(np.pad(queue, (0, x.size - m)), passe_bas(coupure))
    queue /= np.sqrt(np.sum(queue ** 2)) + 1e-12
    mouille = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(queue), x.size)
    return clair * x + (1 - clair) * mouille


def poser(piste, son, debut):
    """Ajoute son à piste à partir de debut, en revenant au début si on dépasse."""
    n = piste.size
    idx = (int(debut) + np.arange(son.size)) % n
    np.add.at(piste, idx, son)


def temps(duree):
    return np.arange(int(duree * SR)) / SR


# ---------------------------------------------------------------------------
# Les ambiances
# ---------------------------------------------------------------------------

def vent(rng, d=48):
    """Le hall : un vent doux en haut de la tour."""
    n = d * SR
    grave = bruit(rng, n, produit(bande(380, 0.9), brun)) * lent(rng, n, 9, 0.75)
    sifflet = bruit(rng, n, bande(900, 0.35)) * lent(rng, n, 7, 1.0) ** 2
    souffle = bruit(rng, n, produit(rose, passe_bas(2500))) * 0.25
    return grave + 0.35 * sifflet + souffle


def grillon(rng, n, f0, periode, force):
    piste = np.zeros(n)
    t = temps(0.016)
    impulsion = np.sin(2 * np.pi * f0 * t) * np.sin(np.pi * t / t[-1]) ** 2
    chant = np.zeros(int(0.12 * SR))
    for k in range(3):
        poser(chant, impulsion, k * 0.032 * SR)
    pos = rng.uniform(0, periode) * SR
    while pos < n:
        poser(piste, chant * force * rng.uniform(0.75, 1.0), pos)
        pos += periode * SR * rng.uniform(0.92, 1.08)
    return piste


def nuit(rng, d=36):
    """L'Observatoire : une nuit dehors, des grillons au loin."""
    n = d * SR
    fond = bruit(rng, n, produit(bande(300, 1.0), brun)) * lent(rng, n, 5, 0.5) * 0.5
    chants = sum(grillon(rng, n, f, p, a) for f, p, a in
                 [(4600, 0.85, 1.0), (4250, 1.1, 0.6), (4900, 0.7, 0.35), (4400, 1.3, 0.25)])
    chants = reverb(chants, 0.8, rng, clair=0.5)
    return fond + 2.2 * chants


def oiseau(rng):
    """Un petit motif de gazouillis : glissandos rapides."""
    notes = []
    for _ in range(rng.integers(2, 6)):
        dur = rng.uniform(0.05, 0.16)
        t = temps(dur)
        f1, f2 = rng.uniform(2200, 4800, 2)
        f = f1 + (f2 - f1) * (t / dur) ** rng.uniform(0.5, 2)
        phase = 2 * np.pi * np.cumsum(f) / SR
        env = np.sin(np.pi * t / dur) ** 2
        notes.append(np.sin(phase + 0.6 * np.sin(2 * np.pi * 35 * t)) * env)
        notes.append(np.zeros(int(rng.uniform(0.03, 0.12) * SR)))
    return np.concatenate(notes)


def oiseaux(rng, n, par_minute, force):
    piste = np.zeros(n)
    nb = int(par_minute * n / SR / 60)
    for _ in range(nb):
        poser(piste, oiseau(rng) * force * rng.uniform(0.3, 1.0), rng.uniform(0, n))
    return reverb(piste, 1.2, rng, clair=0.35)


def matin(rng, d=48):
    """Les Actualités : un matin calme, quelques oiseaux au loin."""
    n = d * SR
    air = bruit(rng, n, produit(rose, passe_bas(1200))) * lent(rng, n, 6, 0.4) * 0.35
    return air + filtrer(oiseaux(rng, n, 14, 1.0), passe_bas(5000))


def feu(rng, d=40):
    """Apprendre : un feu de cheminée, comme dans une bibliothèque."""
    n = d * SR
    souffle = bruit(rng, n, produit(brun, passe_bas(250))) * lent(rng, n, 30, 0.5)
    piste = np.zeros(n)
    densite = lent(rng, n, 12, 0.8)
    pos = 0.0
    while pos < n:
        taille = rng.pareto(2.5) + 0.2
        dur = min(0.002 + 0.004 * taille, 0.03)
        t = temps(dur)
        clic = rng.normal(size=t.size) * np.exp(-t / (dur / 4)) * min(taille, 4)
        poser(piste, clic, pos)
        pos += rng.exponential(1 / (14 * densite[int(pos) % n] + 1)) * SR
    craquements = filtrer(piste, produit(passe_haut(900), passe_bas(7000)))
    craquements = reverb(craquements, 0.25, rng, clair=0.7)
    return souffle + 0.25 * craquements


def piece(rng, d=40):
    """La classe : une pièce calme, une fenêtre entrouverte sur la cour."""
    n = d * SR
    ton = bruit(rng, n, produit(rose, passe_bas(450))) * 0.6
    dehors = filtrer(oiseaux(rng, n, 6, 1.0), passe_bas(2500)) * 0.25
    return ton + dehors


def gare(rng, d=60):
    """La gare : un grand hall, une rumeur lointaine, un train qui passe."""
    n = d * SR
    rumeur = bruit(rng, n, produit(bande(250, 1.2), brun)) * lent(rng, n, 10, 0.4)
    pas = np.zeros(n)
    pos = 0.0
    while pos < n:
        t = temps(0.04)
        poser(pas, rng.normal(size=t.size) * np.exp(-t / 0.008) * rng.uniform(0.2, 1), pos)
        pos += rng.exponential(0.18) * SR
    pas = reverb(filtrer(pas, bande(1200, 1.0)), 3.0, rng, clair=0.08, coupure=2500)
    # Un train au loin : une longue houle grave qui monte puis s'éloigne.
    train = np.zeros(n)
    tt = temps(16)
    env = np.sin(np.pi * tt / 16) ** 3
    roul = bruit(rng, tt.size, produit(bande(140, 0.8), brun)) * (1 + 0.3 * np.sin(2 * np.pi * 2.1 * tt))
    poser(train, roul * env, 0.55 * n)
    return rumeur + 0.8 * pas + 0.9 * train


def pluie(rng, d=40):
    """S'exercer : une pluie fine sur la fenêtre."""
    n = d * SR
    rideau = bruit(rng, n, produit(bande(3000, 1.3), rose)) * lent(rng, n, 4, 0.25)
    gouttes = np.zeros(n)
    pos = 0.0
    while pos < n:
        f0 = rng.uniform(1800, 5500)
        t = temps(0.012)
        poser(gouttes, np.sin(2 * np.pi * f0 * t) * np.exp(-t / 0.002) * rng.uniform(0.1, 1), pos)
        pos += rng.exponential(1 / 90) * SR
    egout = np.zeros(n)
    pos = 0.0
    while pos < n:
        t = temps(0.08)
        f = 700 + 500 * t / 0.08
        poser(egout, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.02), pos)
        pos += rng.uniform(1.2, 2.4) * SR
    return rideau + 0.9 * gouttes + 0.15 * reverb(egout, 0.4, rng)


def vagues(rng, d=64):
    """Le Cap : la mer, des vagues qui viennent et se retirent."""
    n = d * SR
    # Des vagues d'intervalles variés, dont la somme fait exactement la boucle.
    ecarts = rng.uniform(8, 12, 7)
    ecarts *= d / ecarts.sum()
    debuts = np.concatenate([[0], np.cumsum(ecarts)[:-1]]) + rng.uniform(0, 3)
    houle = np.zeros(n)
    ecume = np.zeros(n)
    for deb, force in zip(debuts, rng.uniform(0.55, 1.0, debuts.size)):
        t = temps(12)
        # Fondu de fin : une vague ne s'arrête jamais net.
        fin = np.clip((12 - t) / 3, 0, 1)
        fin = 0.5 - 0.5 * np.cos(np.pi * fin)
        montee = (1 - np.exp(-t / 1.2)) ** 2
        houle_v = montee * np.exp(-t / 3.2) * fin
        ecume_v = np.clip(t - 1.2, 0, None) ** 1.5 * np.exp(-(t - 1.2) / 1.6) * fin
        poser(houle, force * houle_v / houle_v.max(), deb * SR)
        poser(ecume, force * ecume_v / ecume_v.max(), deb * SR)
    fond = bruit(rng, n, produit(bande(350, 1.4), brun)) * (0.35 + 0.5 * houle)
    rouleau = bruit(rng, n, bande(900, 1.0)) * houle ** 1.5
    retrait = bruit(rng, n, produit(bande(3500, 1.1), rose)) * ecume ** 1.2
    return fond + 0.8 * rouleau + 0.7 * retrait


def ruisseau(rng, d=40):
    """Les 7 domaines : un ruisseau dans un jardin."""
    n = d * SR
    eau = bruit(rng, n, produit(bande(1400, 1.1), rose)) * lent(rng, n, 20, 0.3) * 0.6
    bulles = np.zeros(n)
    pos = 0.0
    while pos < n:
        dur = rng.uniform(0.015, 0.05)
        t = temps(dur)
        f0 = rng.uniform(350, 1300)
        f = f0 * (1 + 0.8 * t / dur)
        b = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur / 3)) * (1 - np.exp(-t / 0.002))
        poser(bulles, b * rng.uniform(0.1, 1), pos)
        pos += rng.exponential(1 / 35) * SR
    return eau + 0.5 * reverb(bulles, 0.3, rng, clair=0.6)


def horloge(rng, d=48):
    """La frise : une grande salle de musée, une pendule lente au fond."""
    n = d * SR
    salle = bruit(rng, n, produit(rose, passe_bas(500))) * lent(rng, n, 6, 0.3) * 0.5
    # Le balancier : un « tic » et un « tac » un peu différents, une seconde d'écart.
    # 48 s font 48 battements exacts : la boucle raccorde sans à-coup.
    battements = np.zeros(n)
    for k in range(d):
        t = temps(0.06)
        f0 = 1900 if k % 2 == 0 else 1650
        coup = np.sin(2 * np.pi * f0 * t) * np.exp(-t / 0.006)
        coup += 0.6 * rng.normal(size=t.size) * np.exp(-t / 0.002)
        poser(battements, coup * rng.uniform(0.85, 1.0), (k + 0.5) * SR + rng.normal(0, 0.002) * SR)
    battements = filtrer(battements, produit(bande(1700, 1.2), passe_bas(4000)))
    battements = reverb(battements, 2.2, rng, clair=0.15, coupure=3000)
    return salle + 0.55 * battements


def terrasse(rng, d=56):
    """Langues : une terrasse de café à l'étranger, une rumeur lointaine et douce."""
    n = d * SR
    # La rumeur : plusieurs voix sans mots, du bruit de la bande de la parole
    # dont le volume suit le rythme des syllabes (4 à 5 par seconde).
    rumeur = np.zeros(n)
    for _ in range(9):
        voix = bruit(rng, n, bande(rng.uniform(450, 900), 0.6))
        syllabes = lent(rng, n, int(d * rng.uniform(3.5, 5)), 1.0) ** 2
        phrases = lent(rng, n, int(d / 3), 1.0) ** 3
        rumeur += voix * syllabes * phrases
    rumeur = reverb(filtrer(rumeur, passe_bas(1800)), 1.0, rng, clair=0.2, coupure=2000)
    air = bruit(rng, n, produit(rose, passe_bas(900))) * 0.3
    # De temps en temps, une tasse posée sur une soucoupe.
    tasses = np.zeros(n)
    pos = rng.uniform(1, 4) * SR
    while pos < n:
        t = temps(0.5)
        coup = sum(np.sin(2 * np.pi * f * t) * np.exp(-t / dec) for f, dec in
                   [(rng.uniform(2400, 3200), 0.12), (rng.uniform(4300, 5600), 0.06), (rng.uniform(6800, 7600), 0.03)])
        poser(tasses, coup * rng.uniform(0.15, 0.4), pos)
        pos += rng.uniform(5, 11) * SR
    tasses = reverb(tasses, 0.6, rng, clair=0.4)
    return 0.8 * rumeur + air + 0.25 * tasses


AMBIANCES = {
    'vent': vent,
    'ruisseau': ruisseau,
    'nuit': nuit,
    'matin': matin,
    'feu': feu,
    'piece': piece,
    'gare': gare,
    'pluie': pluie,
    'vagues': vagues,
    'horloge': horloge,
    'terrasse': terrasse,
}


def ecrire(nom, x):
    x = x - x.mean()
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-12) * 0.12  # même niveau moyen pour tous
    pic = np.max(np.abs(x))
    if pic > 0.95:
        x *= 0.95 / pic
    pcm = (x * 32767).astype('<i2')
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, nom + '.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        base = os.path.join(SORTIE, nom)
        ff = ['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1']
        subprocess.run(ff + ['-c:a', 'libvorbis', '-q:a', '1', base + '.ogg'], check=True)
        subprocess.run(ff + ['-c:a', 'libmp3lame', '-b:a', '56k', base + '.mp3'], check=True)


def main():
    os.makedirs(SORTIE, exist_ok=True)
    noms = sys.argv[1:] or list(AMBIANCES)
    for i, nom in enumerate(AMBIANCES):
        if nom not in noms:
            continue
        rng = np.random.default_rng(2026_11_27 + i)
        ecrire(nom, AMBIANCES[nom](rng))
        print('✓', nom)


if __name__ == '__main__':
    main()
