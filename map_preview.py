"""Play a ReForge map using the shared engine."""

import sys

import pygame

from reforge_engine import MapPlayers, run
from reforge_map import COLUMNS, ROWS, SPAWN_COLOR, TILE_SIZE, load_textures, read_map

WINDOW_SIZE = (COLUMNS * TILE_SIZE, ROWS * TILE_SIZE)
WASD = {pygame.K_a: (-1, 0), pygame.K_d: (1, 0), pygame.K_w: (0, -1), pygame.K_s: (0, 1)}
ARROWS = {
    pygame.K_LEFT: (-1, 0), pygame.K_RIGHT: (1, 0),
    pygame.K_UP: (0, -1), pygame.K_DOWN: (0, 1),
}
SECOND_PLAYER_COLOR = "#ffb86b"
SOLO_TITLE = "ReForge Preview | WASD or arrows · Enter to add P2 · Esc to close"
DUO_TITLE = "ReForge Preview | P1 WASD · P2 arrows · Enter to remove P2"


class MapScene:
    def __init__(self, project: dict) -> None:
        self.tiles = project["tiles"]
        self.terrain = project["terrain"]
        self.heights = project["heights"]
        self.party = MapPlayers(project)
        self.party.add_player("p1")
        self.second_player = False
        self.textures = load_textures(project.get("images"))
        pygame.font.init()
        self.font = pygame.font.Font(None, 17)

    def handle_event(self, event: pygame.event.Event) -> None:
        if event.type != pygame.KEYDOWN:
            return
        if event.key == pygame.K_RETURN:
            if self.second_player:
                self.party.remove_player("p2")
            else:
                self.party.add_player("p2")
            self.second_player = not self.second_player
            pygame.display.set_caption(DUO_TITLE if self.second_player else SOLO_TITLE)
        elif event.key in WASD:
            self.party.move_player("p1", *WASD[event.key])
        elif event.key in ARROWS:
            self.party.move_player("p2" if self.second_player else "p1", *ARROWS[event.key])

    def update(self, dt: float) -> None:
        pass  # This preview moves one tile per keypress.

    def draw(self, surface: pygame.Surface) -> None:
        for y, row in enumerate(self.tiles):
            for x, tile in enumerate(row):
                bounds = (x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE)
                surface.blit(self.textures[self.terrain[y][x]], bounds[:2])
                pygame.draw.rect(surface, "#f3b76d" if tile == "wall" else "#1c2738", bounds, width=2 if tile == "wall" else 1)
                height = self.heights[y][x]
                if height:
                    label = self.font.render(str(height), True, "#fff4dc", "#17212f")
                    surface.blit(label, (bounds[0] + 3, bounds[1] + 3))
        players = self.party.players
        for player in players:
            x, y = player.position
            center = (x * TILE_SIZE + TILE_SIZE // 2, y * TILE_SIZE + TILE_SIZE // 2)
            primary = player.player_id == "p1"
            overlapping = not primary and player.position == players[0].position
            color = SPAWN_COLOR if primary else SECOND_PLAYER_COLOR
            radius = TILE_SIZE // 3 + (3 if overlapping else 0)
            pygame.draw.circle(surface, color, center, radius, width=2 if overlapping else 0)


def play(project: dict) -> None:
    try:
        run(MapScene(project), title=SOLO_TITLE, size=WINDOW_SIZE)
    finally:
        pygame.font.quit()


if __name__ == "__main__":
    if len(sys.argv) == 2:
        with open(sys.argv[1], encoding="utf-8") as source:
            play(read_map(source))
    else:
        play(read_map(sys.stdin))
