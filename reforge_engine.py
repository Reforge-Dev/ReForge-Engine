"""Reusable window and frame loop for ReForge apps."""

from dataclasses import dataclass
from typing import Protocol

import pygame


@dataclass(frozen=True, slots=True)
class Player:
    """A player's identity and current tile on a map."""

    player_id: str
    position: tuple[int, int]


class MapPlayers:
    """Manage players on a grid using the map's shared movement rules."""

    def __init__(self, project: dict) -> None:
        self._tiles = project["tiles"]
        self._heights = project["heights"]
        self._walkable = {tuple(cell) for cell in project.get("walkable", [])}
        self._spawn = tuple(project["spawn"])
        self._players: dict[str, Player] = {}

    @property
    def players(self) -> tuple[Player, ...]:
        return tuple(self._players.values())

    def add_player(self, player_id: str, position: tuple[int, int] | None = None) -> Player:
        """Join at the map spawn or at a specified walkable tile."""
        if player_id in self._players:
            raise ValueError(f"Player {player_id!r} is already on this map.")
        position = self._spawn if position is None else position
        x, y = position
        if not self._is_floor(x, y) or (
            position != self._spawn and self._walkable and position not in self._walkable
        ):
            raise ValueError("Players must spawn on a walkable floor or at the map spawn.")
        player = Player(player_id, position)
        self._players[player_id] = player
        return player

    def remove_player(self, player_id: str) -> None:
        del self._players[player_id]

    def move_player(self, player_id: str, dx: int, dy: int) -> bool:
        """Try to move one tile horizontally or vertically. Return whether it worked."""
        player = self._players[player_id]
        if (dx, dy) not in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            return False
        x, y = player.position
        next_x, next_y = x + dx, y + dy
        if (
            not self._is_floor(next_x, next_y)
            or (self._walkable and (next_x, next_y) not in self._walkable)
            or abs(self._heights[next_y][next_x] - self._heights[y][x]) > 1
        ):
            return False
        self._players[player_id] = Player(player_id, (next_x, next_y))
        return True

    def _is_floor(self, x: int, y: int) -> bool:
        return 0 <= y < len(self._tiles) and 0 <= x < len(self._tiles[y]) and self._tiles[y][x] == "floor"


class Scene(Protocol):
    """A scene supplies its own input handling, update rules, and drawing."""

    def handle_event(self, event: pygame.event.Event) -> None: ...

    def update(self, dt: float) -> None: ...

    def draw(self, surface: pygame.Surface) -> None: ...


WINDOW_SIZE = (960, 540)
TARGET_FPS = 60
MAX_FRAME_SECONDS = 0.05


def run(scene: Scene, *, title: str = "ReForge", size: tuple[int, int] = WINDOW_SIZE) -> None:
    """Run one scene until the player closes the window or presses Escape."""
    pygame.display.init()
    try:
        screen = pygame.display.set_mode(size)
        pygame.display.set_caption(title)
        clock = pygame.time.Clock()

        while True:
            # Clock.tick returns milliseconds. Cap long pauses to avoid a big jump.
            dt = min(clock.tick(TARGET_FPS) / 1000, MAX_FRAME_SECONDS)

            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    return
                if event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
                    return
                scene.handle_event(event)

            scene.update(dt)
            scene.draw(screen)
            pygame.display.flip()
    finally:
        pygame.display.quit()
