# Cleveland Road Data Caching

## Overview
The simulation now supports local caching of Cleveland road data to reduce dependency on OpenStreetMap servers and improve loading times.

## How It Works

### First Run (No Cache)
1. Application tries to load `cleveland-roads.json` from the local directory
2. If not found, fetches data from OSM Overpass API
3. Automatically downloads the fetched data as `cleveland-roads.json`
4. User should save this file in the same directory as `index.html`

### Subsequent Runs (With Cache)
1. Application loads road data from local `cleveland-roads.json`
2. Much faster loading, no network dependency
3. "Refresh from OSM" button available to update data when needed

## Files
- `cleveland-roads.json` - Cached road data (auto-generated, not in repo)
- Main application files remain unchanged

## Usage
1. Run the simulation for the first time
2. When prompted, save the downloaded `cleveland-roads.json` file
3. Place it in the same directory as `index.html`
4. Refresh the page - it should now load much faster from cache
5. Use "Refresh from OSM" button to update the cache when needed

## Benefits
- ✅ Faster loading times
- ✅ Reduced server load on OSM
- ✅ Offline capability (once cached)
- ✅ Maintains OSM refresh functionality
- ✅ Easy to use for other cities (just refresh from OSM with different bounds)
