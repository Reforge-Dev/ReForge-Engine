# ReForge-Engine
Modular 2D game engine and no-code visual editor

## Run the engine demo

With Python 3.12 installed, run these commands from the engine repo in Kiro:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe demo.py
```

Use WASD or the arrow keys to move, R to recenter, and Esc to quit.

## Use the engine from another app

From the app's own Python environment, install your local engine checkout. Replace the path if your checkout is elsewhere.

```powershell
python -m pip install -e "C:\Hackathons\Kiro"
```

Each app owns its entry point and gameplay. Define a scene with the same three methods as the demo:

- `handle_event(event)` handles app-specific input events.
- `update(dt)` updates app state. The elapsed time `dt` is in seconds.
- `draw(surface)` renders the scene to the window.

Import `run` with `from reforge_engine import run`, then call `run(YourScene(), title="Your App")`. The engine handles the window, frame timing, and shutdown. See [demo.py](demo.py) for a complete example.

The editable install lets changes in your engine checkout take effect the next time you run the app.

## Create a map in the visual editor

From the engine checkout, launch the editor:

```powershell
.\.venv\Scripts\python.exe map_editor.py
```

Click a block in the **Terrain** palette to paint with it. Hover over a block to see its name. Use **Brush** to place walls, set the spawn, and raise or lower tiles. The preview blocks walls and steps taller than one block. File commands are in the **File** dropdown. Use **Playtest** to try the current map without saving. Use **Save As** to make a named JSON project and **Open** to edit it again.

A separate app can keep the JSON in its own repository. To run the map using this checkout's preview, pass the file path to `map_preview.py`:

```powershell
.\.venv\Scripts\python.exe map_preview.py "path\to\my-map.json"
```

The editor creates map data. The preview shows how an app can load that data and use the engine to run its own scene.

### Custom terrain and reusable rooms

New maps begin with a neutral **Blank** tile. Use the included terrain blocks or choose **Import texture…** to add artwork from a PNG, JPEG, or BMP. Imported images are center-cropped and resized to 30 × 30 pixels. The map file stores them with the terrain they paint.

To reuse an area, choose **Room → Select area** and click opposite corners. Choose **Save selected room** to make a `.room.json` file. Open that file from the **Room** menu in any map, rotate it clockwise in 90° steps, and click where its upper-left tile should go. Stamping replaces the wall, terrain, and elevation of every tile in the selected rectangle. It keeps the destination map's spawn and carries over any imported textures used in the room.

### Mark a walkable route

Right-click a floor tile or right-drag across several to mark a route. Start a right-drag on an already marked tile to erase. The green outline follows the route's perimeter. Include the spawn tile or one of its neighbors so the player can enter the route.

Playtest limits movement to marked floor tiles when a route exists. Walls and steps taller than one block still block travel. Maps with no marked route allow travel on any floor tile.

### Add players

In **Playtest**, press Enter to add or remove player two. In solo mode, either WASD or the arrow keys move player one. With two players, WASD controls player one and the arrows control player two.

Apps can import `MapPlayers` from `reforge_engine`, pass in a loaded map, and call `add_player("p1")`, `move_player("p1", 1, 0)`, or `remove_player("p1")`. The `players` property provides the current positions for drawing. Players can share a tile so they can pass through narrow routes. The app decides how to get input and draw each player.
