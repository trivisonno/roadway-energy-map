# Cleveland Traffic Simulation - Roadway Energy Map

A traffic simulation and analysis tool prototype that visualizes realistic vehicle movement through Cleveland's actual street network using Leaflet maps and real OpenStreetMap (OSM) road data.

## Features

- **Interactive Leaflet Map**: Dark-themed map centered on Cleveland, OH
- **Real OSM Road Network**: Fetches actual Cleveland roads from OpenStreetMap using Overpass API (relation 182130)
- **Realistic Traffic Agents**: Vehicles that follow traffic rules with proper acceleration/deceleration
- **Speed Compliance**: Agents respect real speed limits from OSM data or classified defaults
- **Random Walk Algorithm**: Realistic traffic patterns with random direction changes at intersections
- **Real-time Statistics**: Track active agents, current speeds, road speed limits, distance traveled, and simulation time
- **Time Control**: Adjustable time multiplier for faster or slower simulation analysis
- **Intelligent Navigation**: Vehicles follow streets continuously and only change direction at real intersections
- **Visual Trails**: See vehicle paths with fading trail lines
- **Fallback Network**: Falls back to simulated roads if OSM data fails to load

## How to Run

1. Open `index.html` in any modern web browser
2. The simulation will automatically fetch Cleveland's road network from OpenStreetMap
3. Wait for the road network to load (may take 30-60 seconds)
4. Click "Start" to begin the simulation
5. Use controls to:
   - Add new vehicles ("New Vehicle" button)
   - Adjust time passage rate with the time multiplier input
   - Pause and reset the simulation

## Data Source

The simulation uses real road data from OpenStreetMap:
- **Source**: Cleveland, Ohio (OSM relation ID: 182130)
- **API**: Overpass API with multiple server fallbacks
- **Road Types**: All highway types (motorway, primary, secondary, tertiary, residential, etc.)
- **Excludes**: Footways, paths, cycleways, and steps

## Core Components

### TrafficSimulation Class
- Manages the Leaflet map and overall simulation state
- Fetches real road data from OpenStreetMap via Overpass API
- Processes OSM data and builds road network graph
- Handles agent creation and simulation controls
- Tracks statistics and performance metrics

### TrafficAgent Class  
- Individual vehicle simulation with realistic physics
- Vehicles travel at the actual speed limit of their current road
- Smart intersection navigation with probability-based turning decisions (70% straight, 30% turn)
- Continuous movement along streets with direction changes only at intersections
- Visual representation with trails and movement

### Road Network
- Graph-based representation of actual Cleveland streets
- Node-based intersections with real geographic coordinates
- Speed limits from OSM data or intelligent defaults
- Distance calculations using Haversine formula

## Road Classifications

Based on OSM highway tags:
- **Highways** (Red, 4px): motorway, trunk - 65mph default
- **Primary/Secondary** (Orange, 3px): primary, secondary roads - 35mph default  
- **Tertiary** (Orange, 3px): tertiary roads - 30mph default
- **Residential/Local** (Gray, 2px): residential, unclassified - 25mph default
- **Service Roads** (Gray, 2px): service roads - 15mph default

## Technical Details

- Uses Leaflet.js for mapping and visualization
- Fetches real OSM data via Overpass API queries
- Multiple Overpass server fallbacks for reliability
- Realistic physics with acceleration, deceleration, and speed limits
- Graph-based pathfinding for navigation between real intersections
- 60 FPS animation loop for smooth movement
- Coordinate precision handling to avoid floating-point issues

## Network Requirements

- Internet connection required for initial OSM data loading
- Supports CORS-enabled browsers
- Falls back to simulated network if OSM fetch fails

## Future Enhancements

The prototype provides a foundation for advanced features like:
- Multi-modal transportation analysis
- Traffic light integration from OSM data
- Real intersection geometry and turn restrictions
- Speed limit enforcement zones
- Point A to Point B routing with real roads

## Browser Compatibility

Works in all modern browsers that support ES6+ JavaScript, Fetch API, and HTML5 Canvas.
