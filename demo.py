"""A tiny example app built on the ReForge engine."""

import pygame

from reforge_engine import WINDOW_SIZE, run


class DemoScene:
    PLAYER_SPEED = 260  # Pixels per second.
    PLAYER_SIZE = 36
    BACKGROUND = (21, 28, 42)
    PLAYER_COLOR = (68, 213, 231)

    def __init__(self, size: tuple[int, int]) -> None:
        self.width, self.height = size
        self.position = pygame.Vector2(self.width / 2, self.height / 2)

    def handle_event(self, event: pygame.event.Event) -> None:
        if event.type == pygame.KEYDOWN and event.key == pygame.K_r:
            self.position.update(self.width / 2, self.height / 2)

    def update(self, dt: float) -> None:
        keys = pygame.key.get_pressed()
        direction = pygame.Vector2(
            int(keys[pygame.K_d] or keys[pygame.K_RIGHT])
            - int(keys[pygame.K_a] or keys[pygame.K_LEFT]),
            int(keys[pygame.K_s] or keys[pygame.K_DOWN])
            - int(keys[pygame.K_w] or keys[pygame.K_UP]),
        )
        if direction.length_squared() > 0:
            # Normalize so diagonal movement is the same speed as straight movement.
            self.position += direction.normalize() * self.PLAYER_SPEED * dt

        half_size = self.PLAYER_SIZE / 2
        self.position.x = max(half_size, min(self.position.x, self.width - half_size))
        self.position.y = max(half_size, min(self.position.y, self.height - half_size))

    def draw(self, surface: pygame.Surface) -> None:
        surface.fill(self.BACKGROUND)
        player = pygame.Rect(0, 0, self.PLAYER_SIZE, self.PLAYER_SIZE)
        player.center = (round(self.position.x), round(self.position.y))
        pygame.draw.rect(surface, self.PLAYER_COLOR, player, border_radius=6)


if __name__ == "__main__":
    try:
        run(DemoScene(WINDOW_SIZE), title="ReForge Engine Demo", size=WINDOW_SIZE)
    except KeyboardInterrupt:
        # Ctrl+C is a normal way to stop the demo from a terminal.
        pass
