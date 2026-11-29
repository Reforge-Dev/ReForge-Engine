"""Map format shared by the editor and the playable preview."""

import base64
import binascii
import json
from pathlib import Path

import pygame

COLUMNS = 24
ROWS = 16
TILE_SIZE = 30
TERRAIN = (
    "Grass", "Soil", "Dirt Path",
    "Flagstone", "Cobblestone", "Sand",
    "Water", "Wood Planks", "Rough Rock",
)
BLANK_TERRAIN = "Blank"
DEFAULT_TERRAIN = BLANK_TERRAIN
MAX_HEIGHT = 9
MAX_CUSTOM = 9
SPAWN_COLOR = "#67e8b9"
PATH_COLOR = "#49f58a"


def path_edges(cells):
    """Yield only the exposed tile edges, in map-grid coordinates."""
    for x, y in cells:
        if (x, y - 1) not in cells:
            yield (x, y, x + 1, y)
        if (x, y + 1) not in cells:
            yield (x, y + 1, x + 1, y + 1)
        if (x - 1, y) not in cells:
            yield (x, y, x, y + 1)
        if (x + 1, y) not in cells:
            yield (x + 1, y, x + 1, y + 1)


def import_texture(path: Path) -> str:
    image = pygame.image.load(path)
    width, height = image.get_size()
    side = min(width, height)
    square = image.subsurface(((width - side) // 2, (height - side) // 2, side, side))
    tile = pygame.transform.scale(square, (TILE_SIZE, TILE_SIZE))
    return base64.b64encode(pygame.image.tobytes(tile, "RGB")).decode("ascii")


def validate_images(images):
    if not isinstance(images, dict) or len(images) > MAX_CUSTOM:
        raise ValueError(f"Expected up to {MAX_CUSTOM} imported textures.")
    for name, encoded in images.items():
        if not isinstance(name, str) or not name.strip() or len(name) > 48 or name in (BLANK_TERRAIN, *TERRAIN):
            raise ValueError("Invalid imported texture name.")
        if not isinstance(encoded, str) or len(encoded) != TILE_SIZE ** 2 * 4:
            raise ValueError(f"Invalid image data for {name}.")
        try:
            pixels = base64.b64decode(encoded, validate=True)
        except (ValueError, binascii.Error) as error:
            raise ValueError(f"Invalid image data for {name}.") from error
        if len(pixels) != TILE_SIZE ** 2 * 3:
            raise ValueError(f"Invalid image data for {name}.")
    return images


def load_textures(images=None) -> dict[str, pygame.Surface]:
    atlas = pygame.image.load(Path(__file__).with_name("assets") / "terrain-atlas.png")
    cell = atlas.get_width() // 3
    blank = pygame.Surface((TILE_SIZE, TILE_SIZE))
    blank.fill("#344255")
    textures = {BLANK_TERRAIN: blank}
    textures.update({
        name: pygame.transform.scale(
            atlas.subsurface(((index % 3) * cell, (index // 3) * cell, cell, cell)),
            (TILE_SIZE, TILE_SIZE),
        )
        for index, name in enumerate(TERRAIN)
    })
    for name, encoded in (images or {}).items():
        pixels = base64.b64decode(encoded)
        textures[name] = pygame.image.frombytes(pixels, (TILE_SIZE, TILE_SIZE), "RGB")
    return textures


def new_map() -> dict:
    return {
        "version": 2,
        "terrain": [[DEFAULT_TERRAIN] * COLUMNS for _ in range(ROWS)],
        "heights": [[0] * COLUMNS for _ in range(ROWS)],
        "tiles": [
            [
                "wall" if x in (0, COLUMNS - 1) or y in (0, ROWS - 1) else "floor"
                for x in range(COLUMNS)
            ]
            for y in range(ROWS)
        ],
        "spawn": [2, 2],
    }


def read_map(source) -> dict:
    data = json.load(source)
    if not isinstance(data, dict) or data.get("version") not in (1, 2):
        raise ValueError("Expected a ReForge version 1 or 2 map.")
    tiles = data.get("tiles")
    if (
        not isinstance(tiles, list) or len(tiles) != ROWS
        or any(not isinstance(row, list) or len(row) != COLUMNS for row in tiles)
        or any(tile not in ("floor", "wall") for row in tiles for tile in row)
    ):
        raise ValueError("Expected a 24 × 16 grid of floor and wall tiles.")
    spawn = data.get("spawn")
    if (
        not isinstance(spawn, list) or len(spawn) != 2
        or any(type(coordinate) is not int for coordinate in spawn)
    ):
        raise ValueError("Expected a spawn location with two integer coordinates.")
    x, y = spawn
    if not (0 <= x < COLUMNS and 0 <= y < ROWS and tiles[y][x] == "floor"):
        raise ValueError("The spawn must be on a floor tile inside the map.")
    if data["version"] == 1:
        defaults = new_map()
        defaults["terrain"] = [["Flagstone"] * COLUMNS for _ in range(ROWS)]
        data.update(version=2, terrain=defaults["terrain"], heights=defaults["heights"])

    if "walkable" in data:
        walkable = data["walkable"]
        if not isinstance(walkable, list) or any(
            not isinstance(cell, list) or len(cell) != 2
            or any(type(value) is not int for value in cell)
            or not (0 <= cell[0] < COLUMNS and 0 <= cell[1] < ROWS)
            or tiles[cell[1]][cell[0]] != "floor"
            for cell in walkable
        ):
            raise ValueError("Walkable paths must contain only floor tiles inside the map.")

    images = validate_images(data.get("images", {}))
    for name, is_valid in (
        ("terrain", lambda tile: isinstance(tile, str) and (tile in (BLANK_TERRAIN, *TERRAIN) or tile in images)),
        ("heights", lambda height: type(height) is int and 0 <= height <= MAX_HEIGHT),
    ):
        grid = data.get(name)
        if (
            not isinstance(grid, list) or len(grid) != ROWS
            or any(not isinstance(row, list) or len(row) != COLUMNS for row in grid)
            or any(not is_valid(value) for row in grid for value in row)
        ):
            raise ValueError(f"Invalid {name} grid.")
    return data
