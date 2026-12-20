"""Generate the 'minimal' weather icon pack: flat, two-tone, 40x40.

The three existing packs are all gradient-based, which turns to mush at the
18px the hourly icon rows use. This one is solid shapes only — no gradients,
no strokes under 2px — so it survives being small.
"""
import os

OUT = "src/assets/weather-icons-minimal"
S = 40

INK   = "#94A3B8"   # cloud, front
HAZE  = "#CBD5E1"   # cloud, behind
SUN   = "#FBBF24"
MOON  = "#A5B4CB"
RAIN  = "#3B82F6"
SNOW  = "#60B8EC"
BOLT  = "#F59E0B"

def svg(body):
    return (f'<svg width="{S}" height="{S}" viewBox="0 0 {S} {S}" fill="none" '
            f'xmlns="http://www.w3.org/2000/svg">\n{body}\n</svg>\n')

def cloud(cx, cy, k=1.0, fill=INK):
    """Flat cloud from three discs on a rounded slab — no path arcs to get
    wrong, and every piece stays a clean shape when scaled down."""
    def r(v): return round(v * k, 2)
    return (
        f'<circle cx="{round(cx,2)}" cy="{round(cy,2)}" r="{r(7)}" fill="{fill}"/>\n'
        f'<circle cx="{round(cx - r(7.5),2)}" cy="{round(cy + r(2.5),2)}" r="{r(5)}" fill="{fill}"/>\n'
        f'<circle cx="{round(cx + r(7.5),2)}" cy="{round(cy + r(2),2)}" r="{r(5.5)}" fill="{fill}"/>\n'
        f'<rect x="{round(cx - r(12.5),2)}" y="{round(cy + r(1.5),2)}" '
        f'width="{r(25)}" height="{r(6)}" rx="{r(3)}" fill="{fill}"/>'
    )

def sun(cx, cy, rad=7.0, rays=True, fill=SUN):
    out = [f'<circle cx="{cx}" cy="{cy}" r="{rad}" fill="{fill}"/>']
    if rays:
        import math
        for i in range(8):
            a = math.radians(i * 45)
            x1 = cx + math.cos(a) * (rad + 2.6)
            y1 = cy + math.sin(a) * (rad + 2.6)
            x2 = cx + math.cos(a) * (rad + 5.4)
            y2 = cy + math.sin(a) * (rad + 5.4)
            out.append(
                f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" '
                f'stroke="{fill}" stroke-width="2.6" stroke-linecap="round"/>')
    return "\n".join(out)

# Heroicons' solid moon. Kept on one line on purpose: splitting it across
# source lines silently eats the space at each break, and "-9.75 0-1.33"
# becoming "-9.750-1.33" turns the crescent into a fingernail sliver.
MOON_PATH = "M21.752 15.002A9.718 9.718 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"

def moon(cx, cy, k=1.0, fill=MOON):
    """The solid moon, scaled out of its 24-grid and centred on (cx, cy)."""
    sc = (21.0 * k) / 24.0
    tx = cx - 12 * sc
    ty = cy - 12 * sc
    return (f'<g transform="translate({tx:.2f} {ty:.2f}) scale({sc:.4f})">'
            f'<path d="{MOON_PATH}" fill="{fill}"/></g>')

def drops(xs, y, length=5.0, color=RAIN, w=2.6):
    return "\n".join(
        f'<line x1="{x}" y1="{y}" x2="{x - 1.6}" y2="{y + length}" stroke="{color}" '
        f'stroke-width="{w}" stroke-linecap="round"/>' for x in xs)

def flakes(xs, y, color=SNOW):
    return "\n".join(f'<circle cx="{x}" cy="{y + (2.2 if i % 2 else 0)}" r="2.5" '
                     f'fill="{color}"/>' for i, x in enumerate(xs))

def bolt(cx, cy, color=BOLT):
    return (f'<path d="M{cx+1.6} {cy-5.5} L{cx-4.2} {cy+1.2} L{cx-0.4} {cy+1.2} '
            f'L{cx-1.8} {cy+7.5} L{cx+4.4} {cy-0.4} L{cx+0.4} {cy-0.4} Z" fill="{color}"/>')

def bars(ys, color=INK):
    out = []
    for i, y in enumerate(ys):
        inset = 5 if i % 2 == 0 else 9
        out.append(f'<rect x="{inset}" y="{y}" width="{40 - inset * 2}" height="3" '
                   f'rx="1.5" fill="{color}"/>')
    return "\n".join(out)

ICONS = {
    "01d": sun(20, 20, 8.5),
    "01n": moon(20, 20, 1.6),
    # A disc behind the cloud reads better than a full sun here: the rays
    # that survive the overlap are the ones that look like stray marks.
    "02d": sun(26.5, 14, 6.0, rays=False) + "\n" + cloud(18, 22, 0.92),
    "02n": moon(27, 13, 0.85) + "\n" + cloud(18, 22, 0.92),
    "03d": cloud(20, 20, 1.0),
    "03n": cloud(20, 20, 1.0),
    "04d": cloud(26, 13.5, 0.62, HAZE) + "\n" + cloud(17, 23, 0.9),
    "04n": cloud(26, 13.5, 0.62, HAZE) + "\n" + cloud(17, 23, 0.9),
    "09d": cloud(20, 16.5, 0.88) + "\n" + drops([13, 20, 27], 26.5, 6.5),
    "09n": cloud(20, 16.5, 0.88) + "\n" + drops([13, 20, 27], 26.5, 6.5),
    "10d": sun(27.5, 10.5, 5.4, rays=False) + "\n" + cloud(18, 17.5, 0.85)
           + "\n" + drops([14, 21], 27, 6.0),
    "10n": moon(27.5, 10.5, 0.78) + "\n" + cloud(18, 17.5, 0.85)
           + "\n" + drops([14, 21], 27, 6.0),
    "11d": cloud(20, 15, 0.84) + "\n" + bolt(20, 28),
    "11n": cloud(20, 15, 0.84) + "\n" + bolt(20, 28),
    "13d": cloud(20, 16.5, 0.88) + "\n" + flakes([13.5, 20, 26.5], 27),
    "13n": cloud(20, 16.5, 0.88) + "\n" + flakes([13.5, 20, 26.5], 27),
    "50d": bars([12, 19, 26]),
    "50n": bars([12, 19, 26]),
}

os.makedirs(OUT, exist_ok=True)
for code, body in ICONS.items():
    with open(f"{OUT}/{code}.svg", "w") as f:
        f.write(svg(body))
print(f"wrote {len(ICONS)} icons to {OUT}")
