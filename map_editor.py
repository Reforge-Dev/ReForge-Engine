"""Paint, save, and playtest ReForge dungeon maps."""

import json
from pathlib import Path
import subprocess
import sys
import tkinter as tk
from tkinter import filedialog, messagebox, simpledialog, ttk

import pygame

from reforge_map import (
    COLUMNS, DEFAULT_TERRAIN, MAX_HEIGHT, PATH_COLOR, ROWS, SPAWN_COLOR, TILE_SIZE,
    MAX_CUSTOM, import_texture, load_textures, new_map, path_edges, read_map,
)
from reforge_room import capture_room, read_room, rotate_room, stamp_room

BACKGROUND = "#0e1520"
PANEL = "#182334"
CONTROL = "#243449"
TEXT = "#f4f1ea"
MUTED = "#aab9ca"
BRUSHES = ("Paint terrain", "Place wall", "Clear wall", "Set spawn", "Raise", "Lower", "Select room", "Stamp room")


class MapEditor:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.project = new_map()
        self.path: Path | None = None
        self.dirty = False
        self.tool = tk.StringVar(value=BRUSHES[0])
        self.terrain = tk.StringVar(value=DEFAULT_TERRAIN)
        self.last_cell = None
        self.path_paint_mode = True
        self.textures = {}
        self.terrain_icons = {}
        self.terrain_buttons: dict[str, tk.Button] = {}
        self.terrain_tooltip: tk.Toplevel | None = None
        self.room = None
        self.room_start = None
        self.room_end = None
        self.room_label = tk.StringVar(value="No room loaded")
        self.status = tk.StringVar(value="Pick a tool, then click or drag on the map.")

        root.configure(bg=BACKGROUND)
        style = ttk.Style(root)
        style.theme_use("clam")
        style.configure("TCombobox", padding=6, arrowsize=14, arrowcolor=TEXT)
        style.map("TCombobox", fieldbackground=[("readonly", CONTROL)],
                  foreground=[("readonly", TEXT)], background=[("readonly", CONTROL)])
        root.option_add("*TCombobox*Listbox.background", CONTROL)
        root.option_add("*TCombobox*Listbox.foreground", TEXT)
        root.option_add("*TCombobox*Listbox.selectBackground", "#34536a")
        self.build_workspace(root)

    def rebuild_palette(self) -> None:
        self.hide_terrain_tooltip()
        for button in self.terrain_buttons.values():
            button.destroy()
        self.terrain_buttons.clear()
        self.textures.clear()
        self.terrain_icons.clear()
        for name, image in load_textures(self.project.get("images")).items():
            self.textures[name] = self.photo_image(image)

            # Show a textured face with two shaded edges to suggest a terrain block.
            block = pygame.Surface((36, 36))
            block.fill(CONTROL)
            edge = pygame.transform.average_color(image)
            side = tuple(round(channel * 0.55) for channel in edge[:3])
            base = tuple(round(channel * 0.72) for channel in edge[:3])
            pygame.draw.polygon(block, side, [(30, 0), (35, 5), (35, 35), (30, 30)])
            pygame.draw.polygon(block, base, [(0, 30), (30, 30), (35, 35), (5, 35)])
            block.blit(image, (0, 0))
            self.terrain_icons[name] = self.photo_image(block)
        if self.terrain.get() not in self.textures:
            self.terrain.set(DEFAULT_TERRAIN)
        for index, name in enumerate(self.textures):
            self.add_palette_button(index, name)
        self.update_terrain_selection()

    def build_workspace(self, root: tk.Tk) -> None:
        header = tk.Frame(root, bg=BACKGROUND, padx=18, pady=12)
        header.pack(fill="x")
        tk.Label(header, text="ReForge Map Editor", bg=BACKGROUND, fg=TEXT,
                 font=("Segoe UI", 19, "bold")).pack(side="left")
        tk.Button(header, text="Playtest", command=self.playtest, bg=SPAWN_COLOR, fg=BACKGROUND,
                  activebackground="#a7f5d9", relief="flat", padx=14, pady=4).pack(side="right")
        file_button = tk.Menubutton(header, text="File ▾", bg=CONTROL, fg=TEXT,
                                    activebackground=PANEL, activeforeground=TEXT, padx=12, pady=5)
        file_button.pack(side="right", padx=10)
        file_menu = tk.Menu(file_button, tearoff=False)
        for label, command in (
            ("New map", self.create), ("Open map…", self.open),
            ("Save", self.save), ("Save As…", self.save_as),
        ):
            file_menu.add_command(label=label, command=command)
        file_button.configure(menu=file_menu)
        room_button = tk.Menubutton(header, text="Room ▾", bg=CONTROL, fg=TEXT,
                                    activebackground=PANEL, activeforeground=TEXT, padx=12, pady=5)
        room_button.pack(side="right")
        room_menu = tk.Menu(room_button, tearoff=False)
        for label, command in (
            ("Select area", self.begin_room), ("Save selected room…", self.save_room),
            ("Open room…", self.open_room), ("Rotate clockwise", self.turn_room),
            ("Stamp room", self.begin_stamp),
        ):
            room_menu.add_command(label=label, command=command)
        room_button.configure(menu=room_menu)

        workspace = tk.Frame(root, bg=BACKGROUND, padx=18)
        workspace.pack(fill="both")
        panel = tk.Frame(workspace, bg=PANEL, padx=14, pady=14)
        panel.pack(side="left", fill="y", padx=(0, 12))
        tk.Label(panel, text="Brush", bg=PANEL, fg=TEXT,
                 font=("Segoe UI", 10, "bold")).pack(anchor="w")
        ttk.Combobox(panel, textvariable=self.tool, values=BRUSHES,
                     state="readonly", width=16).pack(fill="x", pady=(4, 12))

        tk.Label(panel, text="Terrain", bg=PANEL, fg=TEXT,
                 font=("Segoe UI", 10, "bold")).pack(anchor="w")
        self.palette = tk.Frame(panel, bg=PANEL)
        self.palette.pack(anchor="w", pady=(4, 0))
        self.rebuild_palette()
        tk.Button(panel, text="Import texture…", command=self.add_texture, bg=CONTROL, fg=TEXT,
                  activebackground=CONTROL, activeforeground=TEXT, relief="flat").pack(anchor="w", pady=(8, 0))
        tk.Label(panel, textvariable=self.room_label, bg=PANEL, fg=MUTED).pack(anchor="w", pady=(10, 0))
        tk.Label(panel, text="Mint dot  ·  Spawn\nGold border  ·  Wall\nNumber  ·  Height\nGreen outline  ·  Walkable\nRight-click or drag to mark",
                 justify="left", bg=PANEL, fg=MUTED).pack(anchor="w", pady=(10, 0))
        self.build_canvas(root, workspace)

    def add_palette_button(self, index: int, name: str) -> None:
        button = tk.Button(
            self.palette, image=self.terrain_icons[name], command=lambda terrain=name: self.select_terrain(terrain),
            bg=CONTROL, activebackground=CONTROL, relief="flat", borderwidth=0,
            highlightthickness=2, highlightbackground=PANEL, highlightcolor=TEXT,
            padx=3, pady=3, cursor="hand2", takefocus=True,
        )
        button.grid(row=index // 4, column=index % 4, padx=2, pady=2)
        button.bind("<Enter>", lambda event, terrain=name: self.show_terrain_tooltip(event.widget, terrain))
        button.bind("<FocusIn>", lambda event, terrain=name: self.show_terrain_tooltip(event.widget, terrain))
        button.bind("<Leave>", self.hide_terrain_tooltip)
        button.bind("<FocusOut>", self.hide_terrain_tooltip)
        button.bind("<Return>", lambda event: event.widget.invoke())
        self.terrain_buttons[name] = button

    def build_canvas(self, root: tk.Tk, workspace: tk.Frame) -> None:
        self.canvas = tk.Canvas(
            workspace, width=COLUMNS * TILE_SIZE, height=ROWS * TILE_SIZE,
            bg=PANEL, highlightthickness=0,
        )
        self.canvas.pack(side="left")
        self.canvas.bind("<Button-1>", self.start_paint)
        self.canvas.bind("<B1-Motion>", self.drag_paint)
        self.canvas.bind("<Button-3>", self.start_path)
        self.canvas.bind("<B3-Motion>", self.paint_path)
        tk.Label(root, textvariable=self.status, bg=BACKGROUND, fg=MUTED, padx=18,
                 pady=9, anchor="w").pack(fill="x")
        self.root.bind("<Control-s>", lambda event: self.save())
        self.root.protocol("WM_DELETE_WINDOW", self.close)
        self.refresh()

    def refresh(self) -> None:
        name = self.path.name if self.path else "Untitled"
        self.root.title(f"ReForge Map Editor — {name}{' *' if self.dirty else ''}")
        self.canvas.delete("all")
        for y, row in enumerate(self.project["tiles"]):
            for x, tile in enumerate(row):
                left, top = x * TILE_SIZE, y * TILE_SIZE
                material = self.project["terrain"][y][x]
                self.canvas.create_image(left, top, anchor="nw", image=self.textures[material])
                self.canvas.create_rectangle(
                    left, top, left + TILE_SIZE - 1, top + TILE_SIZE - 1,
                    outline="#f3b76d" if tile == "wall" else "#1c2738",
                    width=2 if tile == "wall" else 1,
                )
                height = self.project["heights"][y][x]
                if height:
                    self.canvas.create_rectangle(left + 3, top + 3, left + 14, top + 17,
                                                 fill=BACKGROUND, outline="")
                    self.canvas.create_text(left + 9, top + 10, text=str(height), fill=TEXT)
                if [x, y] == self.project["spawn"]:
                    self.canvas.create_oval(left + 9, top + 9, left + 21, top + 21,
                                            fill=SPAWN_COLOR, outline=BACKGROUND)

        cells = {tuple(cell) for cell in self.project.get("walkable", [])}
        for edge in path_edges(cells):
            coordinates = [coordinate * TILE_SIZE for coordinate in edge]
            self.canvas.create_line(*coordinates, fill=PATH_COLOR, width=3, capstyle="projecting")

        if self.room_start is not None:
            x, y = self.room_start
            end_x, end_y = self.room_end or self.room_start
            self.canvas.create_rectangle(
                min(x, end_x) * TILE_SIZE + 1, min(y, end_y) * TILE_SIZE + 1,
                (max(x, end_x) + 1) * TILE_SIZE - 1, (max(y, end_y) + 1) * TILE_SIZE - 1,
                outline=SPAWN_COLOR, width=3, dash=(5, 3),
            )

    def photo_image(self, image: pygame.Surface) -> tk.PhotoImage:
        width, height = image.get_size()
        header = f"P6\n{width} {height}\n255\n".encode("ascii")
        pixels = pygame.image.tobytes(image, "RGB")
        return tk.PhotoImage(master=self.root, data=header + pixels, format="PPM")

    def select_terrain(self, name: str) -> None:
        self.terrain.set(name)
        self.tool.set("Paint terrain")
        self.update_terrain_selection()
        self.status.set(f"{name} selected. Click or drag on the map to paint.")

    def update_terrain_selection(self) -> None:
        for name, button in self.terrain_buttons.items():
            selected = name == self.terrain.get()
            button.configure(highlightbackground=SPAWN_COLOR if selected else PANEL)

    def show_terrain_tooltip(self, button: tk.Widget, name: str) -> None:
        self.hide_terrain_tooltip()
        tooltip = tk.Toplevel(self.root)
        tooltip.overrideredirect(True)
        tooltip.attributes("-topmost", True)
        x = button.winfo_rootx()
        y = button.winfo_rooty() + button.winfo_height() + 4
        tooltip.geometry(f"+{x}+{y}")
        tk.Label(tooltip, text=name, bg=CONTROL, fg=TEXT, padx=8, pady=4).pack()
        self.terrain_tooltip = tooltip

    def hide_terrain_tooltip(self, event: tk.Event | None = None) -> None:
        if self.terrain_tooltip is not None:
            self.terrain_tooltip.destroy()
            self.terrain_tooltip = None

    def start_path(self, event: tk.Event) -> None:
        cell = [event.x // TILE_SIZE, event.y // TILE_SIZE]
        self.path_paint_mode = cell not in self.project.get("walkable", [])
        self.paint_path(event)

    def paint_path(self, event: tk.Event) -> None:
        x, y = event.x // TILE_SIZE, event.y // TILE_SIZE
        if not (0 <= x < COLUMNS and 0 <= y < ROWS):
            return
        if self.project["tiles"][y][x] == "wall":
            self.status.set("Clear the wall before marking this tile walkable.")
            return
        cell = [x, y]
        walkable = self.project.get("walkable", [])
        if (cell in walkable) == self.path_paint_mode:
            return
        if self.path_paint_mode:
            walkable.append(cell)
        else:
            walkable.remove(cell)
        self.project["walkable"] = walkable
        self.dirty = True
        message = "Walkable tiles updated." if walkable else "No route marked. All floors are walkable."
        self.status.set(message)
        self.refresh()

    def start_paint(self, event: tk.Event) -> None:
        self.last_cell = None
        self.paint(event)

    def drag_paint(self, event: tk.Event) -> None:
        if self.tool.get() not in ("Select room", "Stamp room"):
            self.paint(event)

    def paint(self, event: tk.Event) -> None:
        x, y = event.x // TILE_SIZE, event.y // TILE_SIZE
        if not (0 <= x < COLUMNS and 0 <= y < ROWS):
            return
        if self.last_cell == (x, y):
            return
        self.last_cell = (x, y)
        tool = self.tool.get()
        tiles = self.project["tiles"]
        if tool == "Select room":
            if self.room_start is None or self.room_end is not None:
                self.room_start, self.room_end = (x, y), None
                self.status.set("Click the opposite corner of the room.")
            else:
                self.room_end = (x, y)
                self.status.set("Room selected. Choose Room → Save selected room.")
            self.refresh()
            return
        if tool == "Stamp room":
            self.place_room(x, y)
            return
        if tool == "Paint terrain":
            material = self.terrain.get()
            if self.project["terrain"][y][x] == material:
                return
            self.project["terrain"][y][x] = material
        elif tool in ("Raise", "Lower"):
            height = self.project["heights"][y][x]
            next_height = height + (1 if tool == "Raise" else -1)
            if not 0 <= next_height <= MAX_HEIGHT:
                self.status.set(f"Height must be between 0 and {MAX_HEIGHT}.")
                return
            self.project["heights"][y][x] = next_height
        elif tool == "Set spawn":
            if tiles[y][x] != "floor":
                self.status.set("Place the spawn on a floor tile.")
                return
            if self.project["spawn"] == [x, y]:
                return
            self.project["spawn"] = [x, y]
        else:
            tile = "wall" if tool == "Place wall" else "floor"
            if tile == "wall" and self.project["spawn"] == [x, y]:
                self.status.set("Move the spawn before placing a wall there.")
                return
            if tiles[y][x] == tile:
                return
            tiles[y][x] = tile
            if tile == "wall" and [x, y] in self.project.get("walkable", []):
                self.project["walkable"].remove([x, y])
        material = self.project["terrain"][y][x]
        height = self.project["heights"][y][x]
        self.status.set(f"Column {x + 1}, row {y + 1}  ·  {material}  ·  Height {height}")
        self.dirty = True
        self.refresh()

    def add_texture(self) -> None:
        images = self.project.get("images", {})
        if len(images) >= MAX_CUSTOM:
            messagebox.showinfo("Terrain palette full", f"Each map supports {MAX_CUSTOM} imported textures.", parent=self.root)
            return
        filename = filedialog.askopenfilename(
            parent=self.root, filetypes=[("Terrain images", "*.png *.jpg *.jpeg *.bmp")]
        )
        if not filename:
            return
        path = Path(filename)
        name = simpledialog.askstring("Texture name", "Name this terrain texture:",
                                      initialvalue=path.stem[:48], parent=self.root)
        if name is None:
            return
        name = name.strip()
        if not name or len(name) > 48 or name in self.textures:
            messagebox.showerror("Invalid texture name", "Choose a unique name of 1–48 characters.", parent=self.root)
            return
        try:
            image = import_texture(path)
        except (OSError, pygame.error) as error:
            messagebox.showerror("Could not import texture", str(error), parent=self.root)
            return
        self.project.setdefault("images", {})[name] = image
        self.dirty = True
        self.rebuild_palette()
        self.select_terrain(name)
        self.refresh()

    def begin_room(self) -> None:
        self.room_start = self.room_end = None
        self.tool.set("Select room")
        self.status.set("Click one corner of the room, then the opposite corner.")
        self.refresh()

    def save_room(self) -> None:
        if self.room_start is None or self.room_end is None:
            self.begin_room()
            return
        filename = filedialog.asksaveasfilename(
            parent=self.root, defaultextension=".room.json", filetypes=[("ReForge room", "*.room.json")]
        )
        if not filename:
            return
        room = capture_room(self.project, self.room_start, self.room_end)
        try:
            Path(filename).write_text(json.dumps(room, indent=2), encoding="utf-8")
        except OSError as error:
            messagebox.showerror("Could not save room", str(error), parent=self.root)
            return
        self.room = room
        self.begin_stamp()

    def open_room(self) -> None:
        filename = filedialog.askopenfilename(parent=self.root, filetypes=[("ReForge room", "*.room.json")])
        if not filename:
            return
        try:
            with Path(filename).open(encoding="utf-8") as source:
                self.room = read_room(source)
        except (OSError, ValueError) as error:
            messagebox.showerror("Could not open room", str(error), parent=self.root)
            return
        self.begin_stamp()

    def begin_stamp(self) -> None:
        if self.room is None:
            self.status.set("Open or save a room first.")
            return
        self.room_start = self.room_end = None
        cells = self.room["cells"]
        self.room_label.set(f"Room stamp  ·  {len(cells[0])} × {len(cells)}")
        self.tool.set("Stamp room")
        self.status.set("Click the upper-left tile where the room should go.")
        self.refresh()

    def turn_room(self) -> None:
        if self.room is None:
            self.status.set("Open or save a room first.")
            return
        self.room = rotate_room(self.room)
        self.begin_stamp()

    def place_room(self, x: int, y: int) -> None:
        if self.room is None:
            self.status.set("Open or save a room first.")
            return
        previous_count = len(self.project.get("images", {}))
        try:
            stamp_room(self.project, self.room, x, y)
        except ValueError as error:
            self.status.set(str(error))
            return
        if len(self.project["images"]) != previous_count:
            self.rebuild_palette()
        self.dirty = True
        self.status.set(f"Room placed at column {x + 1}, row {y + 1}.")
        self.refresh()

    def can_leave(self) -> bool:
        if not self.dirty:
            return True
        choice = messagebox.askyesnocancel("Unsaved map", "Save your changes?", parent=self.root)
        if choice is None:
            return False
        return self.save() if choice else True

    def create(self) -> None:
        if self.can_leave():
            self.project = new_map()
            self.room_start = self.room_end = None
            self.rebuild_palette()
            self.path = None
            self.dirty = False
            self.status.set("New map. Pick a tool to start painting.")
            self.refresh()

    def open(self) -> None:
        filename = filedialog.askopenfilename(parent=self.root, filetypes=[("ReForge map", "*.json")])
        if not filename or not self.can_leave():
            return
        path = Path(filename)
        try:
            with path.open(encoding="utf-8") as source:
                project = read_map(source)
        except (OSError, ValueError) as error:
            messagebox.showerror("Could not open map", str(error), parent=self.root)
            return
        self.project, self.path = project, path
        self.room_start = self.room_end = None
        self.rebuild_palette()
        self.dirty = False
        self.status.set(f"Opened {path.name}.")
        self.refresh()

    def save(self) -> bool:
        return self.write(self.path) if self.path else self.save_as()

    def save_as(self) -> bool:
        filename = filedialog.asksaveasfilename(
            parent=self.root, defaultextension=".json", filetypes=[("ReForge map", "*.json")]
        )
        return bool(filename) and self.write(Path(filename))

    def write(self, path: Path) -> bool:
        try:
            path.write_text(json.dumps(self.project, indent=2) + "\n", encoding="utf-8")
        except OSError as error:
            messagebox.showerror("Could not save map", str(error), parent=self.root)
            return False
        self.path = path
        self.dirty = False
        self.status.set(f"Saved {path.name}.")
        self.refresh()
        return True

    def playtest(self) -> None:
        preview = Path(__file__).with_name("map_preview.py")
        try:
            process = subprocess.Popen([sys.executable, str(preview)], stdin=subprocess.PIPE)
            with process.stdin as stream:
                stream.write(json.dumps(self.project).encode("utf-8"))
        except OSError as error:
            messagebox.showerror("Could not start playtest", str(error), parent=self.root)
            return
        self.status.set("Playtest opened. Move with WASD or arrows. Press Enter to add player 2.")

    def close(self) -> None:
        if self.can_leave():
            self.root.destroy()


if __name__ == "__main__":
    window = tk.Tk()
    window.resizable(False, False)
    MapEditor(window)
    window.mainloop()
