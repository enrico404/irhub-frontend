"""Generate the IRHub icon: a wall split unit with infrared waves.

One set of shapes feeds both the SVG favicon and the PNG sizes, so the two
cannot drift apart. Run `python scripts/make_icons.py` after editing.

Every colour below comes from src/style.css, so the icon and the app agree.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
ICON_DIR = PUBLIC / "icons"

COPPER = "#c4521a"  # --accent
COPPER_TOP = "#d2631f"  # the light end of the background gradient
COPPER_EDGE = "#96380c"  # the dark end
CREAM = "#fff8f3"  # --accent-ink
SHUTTER = "#f0a45c"  # --accent in the dark theme
SHUTTER_SHADE = "#b8470f"
LED = "#1f8a68"  # the green the app already uses for "on"

BOX = 512  # every coordinate below lives in this square
CORNER = 116  # the squircle radius, 22.7% of the box like iOS

# The indoor unit: body, its two intake slots, the status led and the flap.
UNIT = (72, 94, 440, 234)
UNIT_RADIUS = 46
SLOTS = ((112, 128, 400, 137), (112, 150, 400, 159))
LED_DOT = (392, 136, 8)
SHUTTER_BOX = (96, 216, 416, 258)
SHUTTER_RADIUS = 21
FLAP_SHADE = (112, 232, 400, 244)

# The infrared beam: concentric arcs, dimmer as they travel.
WAVE_ORIGIN = (256, 282)
WAVE_SPREAD = 50.0  # degrees either side of straight down
WAVE_STROKE = 20
WAVES = ((52, 0.95), (94, 0.62), (136, 0.38))

# The maskable safe zone: nothing important outside 80% of the canvas.
SAFE_RADIUS = 0.4 * BOX


def _rrect(box, radius, fill, alpha=1.0):
    return {"kind": "rrect", "box": box, "radius": radius, "fill": fill, "alpha": alpha}


def _dot(cx, cy, radius, fill):
    return {"kind": "dot", "center": (cx, cy), "radius": radius, "fill": fill, "alpha": 1.0}


def _arc(center, radius, spread, width, fill, alpha):
    return {
        "kind": "arc",
        "center": center,
        "radius": radius,
        "spread": spread,
        "width": width,
        "fill": fill,
        "alpha": alpha,
    }


def artwork():
    """The mark itself, without the tile behind it."""
    shapes = [
        _rrect(UNIT, UNIT_RADIUS, CREAM),
        _rrect(SLOTS[0], 4.5, COPPER, 0.20),
        _rrect(SLOTS[1], 4.5, COPPER, 0.20),
        _dot(*LED_DOT, LED),
        _rrect(SHUTTER_BOX, SHUTTER_RADIUS, SHUTTER),
        _rrect(FLAP_SHADE, 6, SHUTTER_SHADE, 0.45),
    ]
    shapes += [_arc(WAVE_ORIGIN, r, WAVE_SPREAD, WAVE_STROKE, CREAM, a) for r, a in WAVES]
    return shapes


def scaled(shapes, factor):
    """Scale every shape about the centre of the drawing box."""
    middle = BOX / 2

    def point(x, y):
        return (middle + (x - middle) * factor, middle + (y - middle) * factor)

    def box(rect):
        x0, y0 = point(rect[0], rect[1])
        x1, y1 = point(rect[2], rect[3])
        return (x0, y0, x1, y1)

    out = []
    for shape in shapes:
        grown = dict(shape)
        if shape["kind"] == "rrect":
            grown["box"] = box(shape["box"])
            grown["radius"] = shape["radius"] * factor
        elif shape["kind"] == "dot":
            grown["center"] = point(*shape["center"])
            grown["radius"] = shape["radius"] * factor
        else:
            grown["center"] = point(*shape["center"])
            grown["radius"] = shape["radius"] * factor
            grown["width"] = shape["width"] * factor
        out.append(grown)
    return out


def extent(shapes):
    """Bounding box of the mark, stroke included."""
    xs, ys = [], []
    for shape in shapes:
        if shape["kind"] == "rrect":
            x0, y0, x1, y1 = shape["box"]
            xs += [x0, x1]
            ys += [y0, y1]
        elif shape["kind"] == "dot":
            cx, cy = shape["center"]
            r = shape["radius"]
            xs += [cx - r, cx + r]
            ys += [cy - r, cy + r]
        else:
            cx, cy = shape["center"]
            r = shape["radius"] + shape["width"] / 2
            half = math.radians(shape["spread"])
            # The arc spans 90±spread, so cosine peaks at the two ends and the
            # stroke can never reach further down than the far cap.
            xs += [cx - r * math.sin(half), cx + r * math.sin(half)]
            ys += [cy + r * math.cos(half), cy + r]
    return min(xs), min(ys), max(xs), max(ys)


def safe_scale(shapes):
    """The largest scale that keeps the whole mark inside the safe circle."""
    x0, y0, x1, y1 = extent(shapes)
    middle = BOX / 2
    far = max(
        math.hypot(x - middle, y - middle)
        for x in (x0, x1)
        for y in (y0, y1)
    )
    return SAFE_RADIUS / far


def _rgb(color):
    return tuple(int(color[i : i + 2], 16) for i in (1, 3, 5))


def _num(value):
    text = f"{value:.2f}".rstrip("0").rstrip(".")
    return text or "0"


def to_svg(shapes):
    """The favicon: a transparent squircle holding the mark."""
    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">',
        "  <defs>",
        '    <linearGradient id="bg" x1="51.2" y1="0" x2="460.8" y2="512" gradientUnits="userSpaceOnUse">',
        f'      <stop offset="0" stop-color="{COPPER_TOP}"/>',
        f'      <stop offset="1" stop-color="{COPPER_EDGE}"/>',
        "    </linearGradient>",
        "  </defs>",
        f'  <rect width="512" height="512" rx="{CORNER}" fill="url(#bg)"/>',
        f'  <rect x="9" y="9" width="494" height="494" rx="{CORNER - 8}" fill="none"'
        ' stroke="#fff" stroke-opacity=".14" stroke-width="3"/>',
    ]

    for shape in shapes:
        alpha = shape["alpha"]
        opacity = "" if alpha == 1 else f' opacity="{_num(alpha)}"'
        if shape["kind"] == "rrect":
            x0, y0, x1, y1 = shape["box"]
            lines.append(
                f'  <rect x="{_num(x0)}" y="{_num(y0)}" width="{_num(x1 - x0)}"'
                f' height="{_num(y1 - y0)}" rx="{_num(shape["radius"])}"'
                f' fill="{shape["fill"]}"{opacity}/>'
            )
        elif shape["kind"] == "dot":
            cx, cy = shape["center"]
            lines.append(
                f'  <circle cx="{_num(cx)}" cy="{_num(cy)}" r="{_num(shape["radius"])}"'
                f' fill="{shape["fill"]}"{opacity}/>'
            )
        else:
            cx, cy = shape["center"]
            r = shape["radius"]
            spread = math.radians(shape["spread"])
            left = (cx - r * math.sin(spread), cy + r * math.cos(spread))
            right = (cx + r * math.sin(spread), cy + r * math.cos(spread))
            path = (
                f'M{_num(left[0])} {_num(left[1])}'
                f'A{_num(r)} {_num(r)} 0 0 0 {_num(right[0])} {_num(right[1])}'
            )
            lines.append(
                f'  <path d="{path}" fill="none" stroke="{shape["fill"]}"'
                f' stroke-width="{_num(shape["width"])}" stroke-linecap="round"{opacity}/>'
            )

    lines.append("</svg>")
    return "\n".join(lines) + "\n"


def _gradient(size, start, end, first, second, samples=96):
    """A true linear ramp: built small, then scaled up. An affine ramp resamples exactly."""
    dx, dy = end[0] - start[0], end[1] - start[1]
    span = dx * dx + dy * dy
    low, high = _rgb(first), _rgb(second)
    small = Image.new("RGB", (samples, samples))
    pixels = small.load()
    for row in range(samples):
        y = (row + 0.5) / samples * BOX
        for column in range(samples):
            x = (column + 0.5) / samples * BOX
            t = min(1.0, max(0.0, ((x - start[0]) * dx + (y - start[1]) * dy) / span))
            pixels[column, row] = tuple(
                round(low[c] + (high[c] - low[c]) * t) for c in range(3)
            )
    return small.resize((size, size), Image.BICUBIC).convert("RGBA")


def _coverage(size, radius):
    """Alpha for the squircle; full coverage when bleeding to the edge."""
    mask = Image.new("L", (size, size), 0)
    if radius is None:
        mask.paste(255, (0, 0, size, size))
        return mask
    pen = ImageDraw.Draw(mask)
    pen.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def render(shapes, size, *, bleed, ring, supersample=4):
    edge = size * supersample
    unit = edge / BOX
    canvas = _gradient(edge, (51.2, 0), (460.8, 512), COPPER_TOP, COPPER_EDGE)
    canvas.putalpha(_coverage(edge, None if bleed else CORNER * unit))

    def paint(mask, color, alpha):
        tinted = Image.new("RGBA", (edge, edge), _rgb(color) + (255,))
        tinted.putalpha(mask.point([int(value * alpha) for value in range(256)]))
        canvas.alpha_composite(tinted)

    if ring:
        inset = 9 * unit
        mask = Image.new("L", (edge, edge), 0)
        ImageDraw.Draw(mask).rounded_rectangle(
            (inset, inset, edge - inset, edge - inset),
            radius=(CORNER - 8) * unit,
            outline=255,
            width=max(1, round(3 * unit)),
        )
        paint(mask, "#ffffff", 0.14)

    for shape in shapes:
        mask = Image.new("L", (edge, edge), 0)
        pen = ImageDraw.Draw(mask)
        if shape["kind"] == "rrect":
            x0, y0, x1, y1 = shape["box"]
            pen.rounded_rectangle(
                (x0 * unit, y0 * unit, x1 * unit, y1 * unit),
                radius=shape["radius"] * unit,
                fill=255,
            )
        elif shape["kind"] == "dot":
            cx, cy = shape["center"]
            r = shape["radius"] * unit
            pen.ellipse((cx * unit - r, cy * unit - r, cx * unit + r, cy * unit + r), fill=255)
        else:
            cx, cy = shape["center"]
            r = shape["radius"] * unit
            width = round(shape["width"] * unit)
            spread = shape["spread"]
            pen.arc(
                (cx * unit - r, cy * unit - r, cx * unit + r, cy * unit + r),
                90 - spread,
                90 + spread,
                fill=255,
                width=width,
            )
            # Pillow cuts arc ends square; round the caps like the SVG stroke does.
            for side in (-1, 1):
                ex = cx * unit + side * r * math.sin(math.radians(spread))
                ey = cy * unit + r * math.cos(math.radians(spread))
                cap = width / 2
                pen.ellipse((ex - cap, ey - cap, ex + cap, ey + cap), fill=255)
        paint(mask, shape["fill"], shape["alpha"])

    return canvas.resize((size, size), Image.LANCZOS)


def main():
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    mark = artwork()

    (PUBLIC / "favicon.svg").write_text(to_svg(mark), encoding="utf-8")

    render(mark, 192, bleed=False, ring=True).save(ICON_DIR / "icon-192.png")
    render(mark, 512, bleed=False, ring=True).save(ICON_DIR / "icon-512.png")
    render(scaled(mark, safe_scale(mark)), 512, bleed=True, ring=False).save(
        ICON_DIR / "icon-maskable-512.png"
    )
    # iOS masks the web clip itself, so this one bleeds and needs no ring.
    render(mark, 180, bleed=True, ring=False).save(ICON_DIR / "apple-touch-icon.png")

    print(f"favicon.svg + 4 png in {ICON_DIR}")


if __name__ == "__main__":
    main()
