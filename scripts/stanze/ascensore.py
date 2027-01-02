"""La porta dell'ascensore, la stessa in Officina e nell'atrio di sotto, così si riconosce.

Le funzioni ricevono `scatola(u, y, d, misure, tinta, tipo, dove=None)`: `u` corre lungo il muro (a destra di chi guarda la porta),
`d` esce verso la stanza, le misure sono larghezza, altezza, spessore.
"""

LARGA, ALTA = 1.6, 2.3
TELAIO, OMBRA, OTTONE = "#2c3036", "#15171a", "#b08d4a"
SPAZZOLATO, GRAFFIO, LUCIDO = "#99a2ad", "#c9ced4", "#e0b65c"
CALDA = "#ffd9a0"


def telaio(scatola, u, luci, dietro=-0.02, davanti=0.14):
    """Stipiti e architrave scuri, soglia consumata, filo di luce calda, indicatore di piano e pulsantiera."""
    mezzo, fondo, spesso = LARGA / 2, (dietro + davanti) / 2, davanti - dietro
    for s in (-1, 1):
        scatola(u + s * (mezzo + 0.08), ALTA / 2, fondo, (0.16, ALTA, spesso), TELAIO, "metal", r=0.02)
    scatola(u, ALTA + 0.09, fondo, (LARGA + 0.32, 0.18, spesso), TELAIO, "metal", r=0.02)
    scatola(u, ALTA - 0.012, davanti - 0.035, (LARGA - 0.1, 0.014, 0.04), CALDA, dove=luci, r=0)
    # La soglia: lastra rigata, più chiara dove si passa.
    scatola(u, 0.008, davanti + 0.02, (LARGA + 0.3, 0.016, 0.34), "#73777c", "metal", r=0)
    scatola(u - 0.05, 0.0175, davanti + 0.03, (0.85, 0.003, 0.24), "#a9adb2", "metal", r=0)
    for dx in (-0.56, -0.2, 0.18, 0.55):
        scatola(u + dx, 0.0195, davanti + 0.02, (0.014, 0.002, 0.3), "#55595e", "metal", r=0)
    # Indicatore di piano: due spie, una accesa.
    scatola(u, ALTA + 0.33, 0.03, (0.46, 0.17, 0.05), TELAIO, "metal", r=0.02)
    scatola(u - 0.1, ALTA + 0.33, 0.06, (0.07, 0.07, 0.01), "#ffb340", dove=luci, r=0)
    scatola(u + 0.1, ALTA + 0.33, 0.058, (0.07, 0.07, 0.008), "#4a3b26", "metal", r=0)
    # Pulsantiera d'ottone a destra, con un tasto acceso.
    x = u + mezzo + 0.34
    scatola(x, 1.4, 0.03, (0.16, 0.34, 0.05), OTTONE, "metal", r=0.012)
    scatola(x, 1.47, 0.062, (0.065, 0.065, 0.012), "#ffcf6a", dove=luci, r=0)
    scatola(x, 1.33, 0.063, (0.065, 0.065, 0.016), "#6a5328", "metal", r=0.006)


def anta(scatola, u, s, d, dove=None):
    """Mezza porta di metallo spazzolato; `s` -1 quella di sinistra, 1 quella di destra."""
    mezza = LARGA / 2
    x = u + s * mezza / 2
    scatola(x, ALTA / 2, d, (mezza - 0.008, ALTA - 0.012, 0.03), SPAZZOLATO, "metal", dove=dove, r=0.006)
    # Bordo e maniglia d'ottone lucido: da lontano si deve capire che è una porta.
    for dx in (-(mezza / 2 - 0.03), mezza / 2 - 0.03):
        scatola(x + dx, ALTA / 2, d + 0.019, (0.045, ALTA - 0.03, 0.01), LUCIDO, "metal", dove=dove, r=0)
    for y in (0.035, 0.24, ALTA - 0.035):
        scatola(x, y, d + 0.019, (mezza - 0.1, 0.045, 0.01), LUCIDO, "metal", dove=dove, r=0)
    maniglia = u + s * 0.13
    scatola(maniglia, 1.12, d + 0.065, (0.045, 0.56, 0.035), LUCIDO, "metal", dove=dove, r=0.012)
    for y in (0.9, 1.34):
        scatola(maniglia, y, d + 0.035, (0.035, 0.035, 0.05), LUCIDO, "metal", dove=dove, r=0)
    # La fuga al centro.
    scatola(u + s * 0.006, ALTA / 2, d + 0.012, (0.008, ALTA - 0.02, 0.012), OMBRA, "metal", dove=dove, r=0)
    # Graffi da carrello, in basso.
    for dx, y, lungo in ((-0.05, 0.36, 0.24), (0.1, 0.43, 0.17), (0.02, 0.52, 0.1)):
        scatola(x + s * dx, y, d + 0.017, (lungo, 0.006, 0.002), GRAFFIO, "metal", dove=dove, r=0)
    if s < 0:
        # Un adesivo mezzo staccato: il corpo piatto e l'angolo che si alza, con il rovescio chiaro.
        scatola(x - 0.04, 1.66, d + 0.018, (0.15, 0.1, 0.002), "#e2a52c", "paint", dove=dove, r=0)
        scatola(x - 0.04, 1.66, d + 0.02, (0.09, 0.018, 0.002), OMBRA, "paint", dove=dove, r=0)
        scatola(x + 0.025, 1.705, d + 0.028, (0.045, 0.035, 0.006), "#e8e4d6", "paint", dove=dove, r=0)
