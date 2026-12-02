#!/usr/bin/env python3
# adapted from FI scripts/make-ios-assets.py @ adfd8dd
"""The phone's icon and launch screen (T4130) from resources/icon.png: the tile full-bleed on 1024x1024 without alpha
(iOS rounds the corners itself), the launch screen in the app's background with the lamp in the middle."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BG = (0x21, 0x1B, 0x23)  # --color-bg of src/renderer/styles (the tile's fill in scripts/make-icon.cjs)
icon = Image.open(ROOT / 'resources/icon.png').convert('RGBA')
# The inside of the computers' tile (its border and margin off – iOS draws the rounded edge): the phone's icon.
tile = icon.crop((24, 24, 488, 488)).resize((1024, 1024), Image.LANCZOS)
# The tile's border curves through the crop's corners (radius 88 of 512, border 8 wide): everything outside the fill's
# rounded square (crop pixels -4..468, radius 92) becomes background, so no arc shows at the corners.
scale = 1024 / 464
inner = ImageDraw.Draw(mask := Image.new('L', (4096, 4096), 0))
inner.rounded_rectangle([(-4 + 2) * scale * 4, (-4 + 2) * scale * 4, (468 - 2) * scale * 4, (468 - 2) * scale * 4], radius=(92 - 2) * scale * 4, fill=255)
mask = mask.resize((1024, 1024), Image.LANCZOS)
out = Image.new('RGB', (1024, 1024), BG)
out.paste(tile, (0, 0), Image.composite(tile.getchannel('A'), Image.new('L', (1024, 1024), 0), mask))
assets = ROOT / 'ios/App/App/Assets.xcassets'
out.save(assets / 'AppIcon.appiconset/AppIcon-512@2x.png', optimize=True)
splash = Image.new('RGB', (2732, 2732), BG)
small = icon.resize((360, 360), Image.LANCZOS)
splash.paste(small, ((2732 - 360) // 2, (2732 - 360) // 2), small)
for name in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
    splash.save(assets / 'Splash.imageset' / name, optimize=True)
print('ok')
