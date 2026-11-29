"""Reusable room stamps. Each cell keeps its wall, terrain, and elevation."""

import json

from reforge_map import BLANK_TERRAIN, COLUMNS, ROWS, MAX_HEIGHT, MAX_CUSTOM, TERRAIN, validate_images


def capture_room(project, start, end):
    left, right = sorted((start[0], end[0]))
    top, bottom = sorted((start[1], end[1]))
    cells = [
        [
            [project[key][y][x] for key in ("tiles", "terrain", "heights")]
            for x in range(left, right + 1)
        ]
        for y in range(top, bottom + 1)
    ]
    names = {cell[1] for row in cells for cell in row}
    images = {name: image for name, image in project.get("images", {}).items() if name in names}
    return {"room_version": 1, "cells": cells, "images": images}


def read_room(source):
    room = json.load(source)
    if not isinstance(room, dict) or room.get("room_version") != 1:
        raise ValueError("Choose a ReForge room file.")
    images = validate_images(room.get("images", {}))
    cells = room.get("cells")
    max_size = max(COLUMNS, ROWS)
    if (
        not isinstance(cells, list) or not 1 <= len(cells) <= max_size
        or not isinstance(cells[0], list) or not 1 <= len(cells[0]) <= max_size
        or any(not isinstance(row, list) or len(row) != len(cells[0]) for row in cells)
    ):
        raise ValueError("Invalid room dimensions.")
    for row in cells:
        for cell in row:
            if (
                not isinstance(cell, list) or len(cell) != 3
                or cell[0] not in ("wall", "floor")
                or not isinstance(cell[1], str) or (cell[1] not in (BLANK_TERRAIN, *TERRAIN) and cell[1] not in images)
                or type(cell[2]) is not int or not 0 <= cell[2] <= MAX_HEIGHT
            ):
                raise ValueError("Invalid room tile.")
    return room


def rotate_room(room):
    return {**room, "cells": [list(column) for column in zip(*reversed(room["cells"]))]}


def stamp_room(project, room, x, y):
    cells = room["cells"]
    if x < 0 or y < 0 or x + len(cells[0]) > COLUMNS or y + len(cells) > ROWS:
        raise ValueError("The room does not fit at that position.")
    spawn_x, spawn_y = project["spawn"]
    if y <= spawn_y < y + len(cells) and x <= spawn_x < x + len(cells[0]):
        if cells[spawn_y - y][spawn_x - x][0] == "wall":
            raise ValueError("Move the spawn before stamping a wall over it.")

    images = project.get("images", {}).copy()
    for name, image in room.get("images", {}).items():
        if name in images and images[name] != image:
            raise ValueError(f'The map already uses a different image named "{name}".')
        images[name] = image
    if len(images) > MAX_CUSTOM:
        raise ValueError(f"A map can use up to {MAX_CUSTOM} imported textures.")

    project["images"] = images
    for row_index, row in enumerate(cells, y):
        for column_index, cell in enumerate(row, x):
            for key, value in zip(("tiles", "terrain", "heights"), cell):
                project[key][row_index][column_index] = value
    if "walkable" in project:
        project["walkable"] = [
            [path_x, path_y] for path_x, path_y in project["walkable"]
            if project["tiles"][path_y][path_x] == "floor"
        ]
