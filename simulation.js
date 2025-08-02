// Cleveland Traffic Simulation - Main JavaScript
class TrafficSimulation {
    constructor() {
        this.map = null;
        this.agents = [];
        this.roads = [];
        this.roadNetwork = new Map();
        this.isRunning = false;
        this.timeMultiplier = 10.0;
        this.startTime = Date.now();
        this.totalDistance = 0;
        this.simulatedTimeElapsed = 0; // Track simulated time in seconds
        
        // Cleveland bounds
        this.clevelandBounds = {
            north: 41.5811,
            south: 41.3831,
            east: -81.4845,
            west: -81.8543
        };
        
        this.init();
    }
    
    async init() {
        this.initMap();
        this.setupControls();
        await this.loadRoadNetwork();
        this.startSimulation();
    }
    
    initMap() {
        // Initialize Leaflet map centered on Cleveland
        this.map = L.map('map').setView([41.4993, -81.6944], 13);
        
        // Add dark tile layer for better visualization
        L.tileLayer('https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a>, &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="http://openstreetmap.org">OpenStreetMap</a> contributors',
            maxZoom: 20
        }).addTo(this.map);
    }
    
    setupControls() {
        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        
        document.getElementById('timeMultiplierInput').addEventListener('input', (e) => this.setTimeMultiplier(e.target.value));
        
        document.getElementById('addAgentBtn').addEventListener('click', () => this.addRandomAgent());
        
        // Road type filter control
        document.getElementById('roadTypeSelect').addEventListener('change', () => this.updateRoadTypeFilter());
        
        // Refresh data from OSM
        document.getElementById('refreshDataBtn').addEventListener('click', () => this.refreshFromOSM());
    }
    
    async loadRoadNetwork() {
        const loading = document.getElementById('loading');
        loading.style.display = 'block';
        
        try {
            // Try to load from local cache first
            const cachedData = await this.loadCachedRoadData();
            if (cachedData) {
                console.log('Loading roads from local cache...');
                this.processOSMRoadData(cachedData);
                console.log(`Loaded ${this.roads.length} road segments from cache`);
            } else {
                // Fetch from OSM if no cache available
                console.log('No local cache found, fetching from OSM...');
                await this.fetchClevelandRoadsFromOSM();
                console.log(`Loaded ${this.roads.length} road segments from OSM`);
            }
        } catch (error) {
            console.error('Error loading road network:', error);
            console.log('Falling back to simulated network');
            // Create a fallback simulated network
            await this.createSimulatedRoadNetwork();
        }
        
        loading.style.display = 'none';
    }
    
    async loadCachedRoadData() {
        try {
            const response = await fetch('./cleveland-roads.json');
            if (response.ok) {
                const data = await response.json();
                console.log('Successfully loaded cached road data');
                return data;
            }
        } catch (error) {
            console.log('No cached road data found or error loading cache:', error.message);
        }
        return null;
    }
    
    async saveCachedRoadData(osmData) {
        try {
            // Create a downloadable JSON file with the OSM data
            const dataStr = JSON.stringify(osmData, null, 2);
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            
            // Create download link
            const url = URL.createObjectURL(dataBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'cleveland-roads.json';
            link.style.display = 'none';
            
            // Trigger download
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            
            console.log('Cleveland road data has been downloaded as cleveland-roads.json');
            console.log('Place this file in the same directory as index.html to enable local caching');
        } catch (error) {
            console.error('Error saving cached road data:', error);
        }
    }
    
    async refreshFromOSM() {
        // Pause the simulation
        const wasRunning = this.isRunning;
        this.pause();
        
        // Clear existing roads and agents
        this.agents.forEach(agent => agent.remove());
        this.agents = [];
        this.roads.forEach(road => {
            if (road.polylineRef) {
                this.map.removeLayer(road.polylineRef);
            }
        });
        this.roads = [];
        this.roadNetwork.clear();
        
        const loading = document.getElementById('loading');
        loading.style.display = 'block';
        
        try {
            console.log('Refreshing road data from OSM...');
            await this.fetchClevelandRoadsFromOSM();
            console.log(`Refreshed ${this.roads.length} road segments from OSM`);
        } catch (error) {
            console.error('Error refreshing from OSM:', error);
            console.log('Falling back to simulated network');
            await this.createSimulatedRoadNetwork();
        }
        
        loading.style.display = 'none';
        
        // Resume simulation if it was running
        if (wasRunning) {
            this.start();
        }
        
        this.updateStats();
    }
    
    startSimulation() {
        // Initial setup for the simulation
        console.log('Traffic simulation initialized and ready');
        // The actual simulation will start when user clicks the Start button
    }
    
    async fetchClevelandRoadsFromOSM() {
        // Overpass API query for Cleveland roads (relation 182130)
        // Include all major road types that we want to filter
        const overpassQuery = `[out:json]; (way(area:3600182130)["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|living_street|unclassified)$"];); out geom;`;
        
        // Try multiple Overpass API servers
        const overpassUrls = [
            'https://overpass-api.de/api/interpreter',
            'https://overpass.kumi.systems/api/interpreter',
            'https://z.overpass-api.de/api/interpreter'
        ];
        
        let lastError;
        
        for (const overpassUrl of overpassUrls) {
            try {
                console.log(`Attempting to fetch from: ${overpassUrl}`);
                
                // Format as GET request with encoded query parameter
                const encodedQuery = encodeURIComponent(overpassQuery);
                const requestUrl = `${overpassUrl}?data=${encodedQuery}`;
                
                const response = await fetch(requestUrl, {
                    method: 'GET',
                    headers: {
                        'Accept': 'application/json',
                    }
                });
                
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const data = await response.json();
                console.log('OSM Data received:', data);
                
                if (!data.elements || data.elements.length === 0) {
                    throw new Error('No road data received from OSM');
                }
                
                // Save the data to local cache for future use
                await this.saveCachedRoadData(data);
                
                this.processOSMRoadData(data);
                return; // Success - exit the retry loop
                
            } catch (error) {
                console.error(`Failed to fetch from ${overpassUrl}:`, error);
                lastError = error;
                // Continue to next server
            }
        }
        
        // If all servers failed, throw the last error
        throw lastError;
    }
    
    processOSMRoadData(osmData) {
        this.roads = [];
        
        if (!osmData.elements || osmData.elements.length === 0) {
            throw new Error('No road data received from OSM');
        }
        
        osmData.elements.forEach((element, index) => {
            if (element.type === 'way' && element.geometry) {
                const coords = element.geometry.map(node => [node.lat, node.lon]);
                
                // Determine road properties from OSM tags
                const highway = element.tags?.highway || 'unclassified';
                const name = element.tags?.name || `Road ${index}`;
                const maxspeed = element.tags?.maxspeed;
                
                // Convert OSM highway types to our classification
                const roadInfo = this.classifyOSMHighway(highway, maxspeed);
                
                this.roads.push({
                    id: `osm_${element.id}`,
                    name: name,
                    coords: coords,
                    speedLimit: roadInfo.speedLimit,
                    type: roadInfo.type,
                    osmTags: element.tags
                });
            }
        });
        
        // Build road network graph
        this.buildRoadNetwork();
        
        // Visualize roads on map
        this.visualizeRoads();
        
        console.log(`Processed ${this.roads.length} roads from OSM data`);
    }
    
    classifyOSMHighway(highway, maxspeed) {
        // Parse speed limit if provided
        let speedLimit = 25; // default
        if (maxspeed) {
            const speed = parseInt(maxspeed);
            if (!isNaN(speed)) {
                speedLimit = speed;
            }
        }
        
        // Classify road type based on OSM highway tag
        switch (highway) {
            case 'motorway':
            case 'motorway_link':
            case 'trunk':
            case 'trunk_link':
                return { type: 'highway', speedLimit: speedLimit || 65 };
            
            case 'primary':
            case 'primary_link':
            case 'secondary':
            case 'secondary_link':
                return { type: 'arterial', speedLimit: speedLimit || 35 };
            
            case 'tertiary':
            case 'tertiary_link':
                return { type: 'arterial', speedLimit: speedLimit || 30 };
            
            case 'residential':
            case 'living_street':
            case 'unclassified':
                return { type: 'local', speedLimit: speedLimit || 25 };
            
            case 'service':
                return { type: 'local', speedLimit: speedLimit || 15 };
            
            default:
                return { type: 'local', speedLimit: speedLimit || 25 };
        }
    }
    
    async createSimulatedRoadNetwork() {
        // Simulate major Cleveland roads and highways
        const majorRoads = [
            // I-90 (East-West)
            { name: 'I-90', coords: [[41.5000, -81.8000], [41.5000, -81.5000]], speedLimit: 65, type: 'highway' },
            // I-71 (North-South)
            { name: 'I-71', coords: [[41.6000, -81.6944], [41.4000, -81.6944]], speedLimit: 65, type: 'highway' },
            // Euclid Avenue
            { name: 'Euclid Ave', coords: [[41.5033, -81.7500], [41.5033, -81.6000]], speedLimit: 35, type: 'arterial' },
            // Superior Avenue  
            { name: 'Superior Ave', coords: [[41.5100, -81.7500], [41.5100, -81.6000]], speedLimit: 35, type: 'arterial' },
            // Carnegie Avenue
            { name: 'Carnegie Ave', coords: [[41.4950, -81.7500], [41.4950, -81.6000]], speedLimit: 35, type: 'arterial' },
            // East 9th Street
            { name: 'E 9th St', coords: [[41.5200, -81.6950], [41.4800, -81.6950]], speedLimit: 25, type: 'local' },
            // West 25th Street
            { name: 'W 25th St', coords: [[41.5200, -81.7050], [41.4800, -81.7050]], speedLimit: 25, type: 'local' },
            // Lorain Avenue
            { name: 'Lorain Ave', coords: [[41.4800, -81.7500], [41.4800, -81.6000]], speedLimit: 35, type: 'arterial' },
            // Detroit Avenue
            { name: 'Detroit Ave', coords: [[41.4850, -81.7500], [41.4850, -81.6000]], speedLimit: 30, type: 'arterial' },
        ];
        
        // Add connecting streets to create a network
        const connectingStreets = [];
        for (let i = 0; i < 20; i++) {
            const lat = 41.48 + (Math.random() * 0.04);
            const startLng = -81.75;
            const endLng = -81.60;
            connectingStreets.push({
                name: `Street ${i}`,
                coords: [[lat, startLng], [lat, endLng]],
                speedLimit: 25,
                type: 'local'
            });
        }
        
        // Add north-south connecting streets
        for (let i = 0; i < 15; i++) {
            const lng = -81.75 + (Math.random() * 0.15);
            const startLat = 41.48;
            const endLat = 41.52;
            connectingStreets.push({
                name: `Avenue ${i}`,
                coords: [[startLat, lng], [endLat, lng]],
                speedLimit: 25,
                type: 'local'
            });
        }
        
        this.roads = [...majorRoads, ...connectingStreets];
        
        // Create road network graph
        this.buildRoadNetwork();
        
        // Visualize roads on map
        this.visualizeRoads();
    }
    
    buildRoadNetwork() {
        // Clear existing network
        this.roadNetwork.clear();
        
        this.roads.forEach((road, index) => {
            if (!road.coords || road.coords.length < 2) return;
            
            const roadId = road.id || `road_${index}`;
            road.id = roadId;
            
            // Create nodes for each coordinate in the road
            road.coords.forEach((coord, coordIndex) => {
                // Round coordinates to avoid floating point precision issues
                const lat = Math.round(coord[0] * 100000) / 100000;
                const lng = Math.round(coord[1] * 100000) / 100000;
                const nodeId = `${lat}_${lng}`;
                
                if (!this.roadNetwork.has(nodeId)) {
                    this.roadNetwork.set(nodeId, {
                        lat: lat,
                        lng: lng,
                        connections: []
                    });
                }
                
                // Connect consecutive coordinates
                if (coordIndex > 0) {
                    const prevCoord = road.coords[coordIndex - 1];
                    const prevLat = Math.round(prevCoord[0] * 100000) / 100000;
                    const prevLng = Math.round(prevCoord[1] * 100000) / 100000;
                    const prevNodeId = `${prevLat}_${prevLng}`;
                    
                    const distance = this.calculateDistance(prevCoord, coord);
                    
                    // Add bidirectional connections (most roads are bidirectional)
                    this.roadNetwork.get(prevNodeId).connections.push({
                        nodeId: nodeId,
                        roadId: roadId,
                        roadName: road.name,
                        distance: distance,
                        speedLimit: road.speedLimit
                    });
                    
                    this.roadNetwork.get(nodeId).connections.push({
                        nodeId: prevNodeId, 
                        roadId: roadId,
                        roadName: road.name,
                        distance: distance,
                        speedLimit: road.speedLimit
                    });
                }
            });
        });
        
        console.log(`Built road network with ${this.roadNetwork.size} nodes`);
    }
    
    visualizeRoads() {
        this.roads.forEach(road => {
            const color = this.getRoadColor(road.type);
            const weight = this.getRoadWeight(road.type);
            
            const polyline = L.polyline(road.coords, {
                color: color,
                weight: weight,
                opacity: 0.7
            }).addTo(this.map);
            
            // Add click event to show road info
            polyline.on('click', (e) => {
                const maxSpeed = road.osmTags?.maxspeed || `${road.speedLimit} mph (default)`;
                const roadName = road.name || 'Unnamed Road';
                const roadType = road.osmTags?.highway || road.type;
                
                const popupContent = `
                    <div style="font-family: Arial, sans-serif;">
                        <h3 style="margin: 0 0 10px 0; color: #333;">${roadName}</h3>
                        <p style="margin: 5px 0;"><strong>Type:</strong> ${roadType}</p>
                        <p style="margin: 5px 0;"><strong>Speed Limit:</strong> ${maxSpeed}</p>
                        <p style="margin: 5px 0;"><strong>Classification:</strong> ${road.type}</p>
                        ${road.osmTags?.surface ? `<p style="margin: 5px 0;"><strong>Surface:</strong> ${road.osmTags.surface}</p>` : ''}
                        ${road.osmTags?.lanes ? `<p style="margin: 5px 0;"><strong>Lanes:</strong> ${road.osmTags.lanes}</p>` : ''}
                    </div>
                `;
                
                L.popup()
                    .setLatLng(e.latlng)
                    .setContent(popupContent)
                    .openOn(this.map);
            });
            
            // Store reference for potential cleanup
            road.polylineRef = polyline;
        });
    }
    
    getRoadColor(type) {
        switch(type) {
            case 'highway': return '#ff4444';
            case 'arterial': return '#ffaa00'; 
            case 'local': return '#888888';
            default: return '#666666';
        }
    }
    
    getRoadWeight(type) {
        switch(type) {
            case 'highway': return 4;
            case 'arterial': return 3;
            case 'local': return 2;
            default: return 1;
        }
    }
    
    createGridNetwork() {
        // Fallback grid network if OSM loading fails
        console.log('Creating fallback grid network');
        this.roads = [];
        
        const gridSize = 0.005;
        const centerLat = 41.4993;
        const centerLng = -81.6944;
        
        // Create horizontal roads
        for (let i = -5; i <= 5; i++) {
            const lat = centerLat + (i * gridSize);
            this.roads.push({
                name: `Horizontal ${i}`,
                coords: [[lat, centerLng - 0.03], [lat, centerLng + 0.03]],
                speedLimit: 25,
                type: 'local'
            });
        }
        
        // Create vertical roads
        for (let i = -6; i <= 6; i++) {
            const lng = centerLng + (i * gridSize);
            this.roads.push({
                name: `Vertical ${i}`,
                coords: [[centerLat - 0.025, lng], [centerLat + 0.025, lng]],
                speedLimit: 25,
                type: 'local'
            });
        }
        
        this.buildRoadNetwork();
        this.visualizeRoads();
    }
    
    calculateDistance(coord1, coord2) {
        const R = 3959; // Earth's radius in miles
        const dLat = (coord2[0] - coord1[0]) * Math.PI / 180;
        const dLng = (coord2[1] - coord1[1]) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(coord1[0] * Math.PI / 180) * Math.cos(coord2[0] * Math.PI / 180) *
                  Math.sin(dLng/2) * Math.sin(dLng/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c;
    }
    
    addRandomAgent() {
        if (this.roadNetwork.size === 0) return;
        
        // Get allowed road types from the filter
        const allowedRoadTypes = this.getAllowedRoadTypes();
        if (allowedRoadTypes.length === 0) {
            console.log('No road types selected - cannot add vehicle');
            return;
        }
        
        // Find nodes that are connected to allowed road types
        const allowedNodes = [];
        for (const [nodeId, node] of this.roadNetwork) {
            // Check if this node has connections to allowed road types
            const hasAllowedConnection = node.connections.some(connection => {
                const road = this.roads.find(r => r.id === connection.roadId);
                if (road) {
                    const roadType = this.getRoadTypeFromOSMHighway(road.osmTags?.highway || road.type);
                    return allowedRoadTypes.includes(roadType);
                }
                return false;
            });
            
            if (hasAllowedConnection) {
                allowedNodes.push({ nodeId, node });
            }
        }
        
        if (allowedNodes.length === 0) {
            console.log('No nodes found on allowed road types - cannot add vehicle');
            return;
        }
        
        // Select a random node from allowed nodes
        const randomIndex = Math.floor(Math.random() * allowedNodes.length);
        const { nodeId: startNodeId, node: startNode } = allowedNodes[randomIndex];
        
        const agent = new TrafficAgent(startNode.lat, startNode.lng, this);
        this.agents.push(agent);
        
        // Zoom to the new agent
        this.map.setView([startNode.lat, startNode.lng], Math.max(this.map.getZoom(), 16), {
            animate: true,
            duration: 1.0
        });
        
        // Flash the new agent marker briefly
        agent.marker.setStyle({
            color: '#ffff00',
            fillColor: '#ffff00'
        });
        
        setTimeout(() => {
            agent.marker.setStyle({
                color: '#00ff00',
                fillColor: '#00ff00'
            });
        }, 2000);
        
        this.updateStats();
    }
    
    start() {
        this.isRunning = true;
        this.startTime = Date.now();
        
        // Add initial agent if none exist
        if (this.agents.length === 0) {
            this.addRandomAgent();
        }
        
        this.animate();
    }
    
    pause() {
        this.isRunning = false;
    }
    
    reset() {
        this.isRunning = false;
        this.agents.forEach(agent => agent.remove());
        this.agents = [];
        this.totalDistance = 0;
        this.simulatedTimeElapsed = 0;
        this.startTime = Date.now();
        this.updateStats();
    }
    
    setTimeMultiplier(inputValue) {
        // Parse decimal from text input, default to 10.0 if invalid
        let multiplier = parseFloat(inputValue);
        if (isNaN(multiplier) || multiplier <= 0) {
            multiplier = 10.0;
        }
        
        this.timeMultiplier = multiplier;
        
        // Update the input field to reflect the actual multiplier set (only if different)
        const currentDisplayValue = parseFloat(document.getElementById('timeMultiplierInput').value);
        if (isNaN(currentDisplayValue) || Math.abs(currentDisplayValue - multiplier) > 0.001) {
            document.getElementById('timeMultiplierInput').value = multiplier.toString();
        }
    }
    
    updateRoadTypeFilter() {
        // Get selected road types from the multi-select
        const select = document.getElementById('roadTypeSelect');
        const selectedTypes = Array.from(select.selectedOptions).map(option => option.value);
        
        // Update road visibility based on selection
        this.roads.forEach(road => {
            if (road.polylineRef) {
                const roadType = this.getRoadTypeFromOSMHighway(road.osmTags?.highway || road.type);
                if (selectedTypes.includes(roadType)) {
                    road.polylineRef.setStyle({ opacity: 0.7 });
                } else {
                    road.polylineRef.setStyle({ opacity: 0.1 });
                }
            }
        });
    }
    
    getRoadTypeFromOSMHighway(highway) {
        // Map OSM highway types to our filter categories
        switch (highway) {
            case 'motorway':
            case 'motorway_link':
            case 'trunk':
            case 'trunk_link':
                return 'highway';
            
            case 'primary':
            case 'primary_link':
                return 'primary';
            
            case 'secondary':
            case 'secondary_link':
                return 'secondary';
            
            case 'tertiary':
            case 'tertiary_link':
                return 'tertiary';
            
            case 'residential':
            case 'living_street':
            case 'unclassified':
                return 'residential';
            
            default:
                return 'residential';
        }
    }
    
    getAllowedRoadTypes() {
        const select = document.getElementById('roadTypeSelect');
        return Array.from(select.selectedOptions).map(option => option.value);
    }
    
    animate() {
        if (!this.isRunning) return;
        
        // Update simulated time based on time multiplier
        // Each frame represents 1/60th of a second, multiplied by the time multiplier
        this.simulatedTimeElapsed += (1/60) * this.timeMultiplier;
        
        this.agents.forEach(agent => agent.update(this.timeMultiplier));
        this.updateStats();
        
        requestAnimationFrame(() => this.animate());
    }
    
    updateStats() {
        document.getElementById('agentCount').textContent = this.agents.length;
        
        if (this.agents.length > 0) {
            const avgSpeed = this.agents.reduce((sum, agent) => sum + agent.currentSpeed, 0) / this.agents.length;
            document.getElementById('currentSpeed').textContent = `${avgSpeed.toFixed(1)} mph`;
            
            // Show the average speed limit of current roads
            const avgSpeedLimit = this.agents.reduce((sum, agent) => sum + (agent.currentSpeedLimit || 25), 0) / this.agents.length;
            document.getElementById('speedLimit').textContent = `${avgSpeedLimit.toFixed(0)} mph`;
            
            this.totalDistance = this.agents.reduce((sum, agent) => sum + agent.distanceTraveled, 0);
            document.getElementById('distance').textContent = `${this.totalDistance.toFixed(2)} miles`;
        } else {
            document.getElementById('speedLimit').textContent = '-- mph';
        }
        
        // Display real time elapsed
        const elapsedSeconds = Math.floor((Date.now() - this.startTime) / 1000);
        const minutes = Math.floor(elapsedSeconds / 60);
        const seconds = elapsedSeconds % 60;
        document.getElementById('realTime').textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        
        // Display simulated time
        const simSeconds = Math.floor(this.simulatedTimeElapsed);
        const simMinutes = Math.floor(simSeconds / 60);
        const simSecondsRemainder = simSeconds % 60;
        document.getElementById('simTime').textContent = `${simMinutes.toString().padStart(2, '0')}:${simSecondsRemainder.toString().padStart(2, '0')}`;
    }
    
    getRandomNextNode(currentNodeId) {
        const currentNode = this.roadNetwork.get(currentNodeId);
        if (!currentNode || currentNode.connections.length === 0) return null;
        
        const randomConnection = currentNode.connections[Math.floor(Math.random() * currentNode.connections.length)];
        return {
            nodeId: randomConnection.nodeId,
            speedLimit: randomConnection.speedLimit,
            distance: randomConnection.distance
        };
    }
}

class TrafficAgent {
    constructor(lat, lng, simulation) {
        this.simulation = simulation;
        this.currentLat = lat;
        this.currentLng = lng;
        this.targetLat = lat;
        this.targetLng = lng;
        this.currentSpeed = 0; // mph
        this.maxSpeed = 25 + Math.random() * 10; // 25-35 mph base speed
        this.currentSpeedLimit = 25; // Current road's speed limit
        this.acceleration = 2 + Math.random() * 2; // mph per update
        this.distanceTraveled = 0;
        this.currentNodeId = null;
        this.targetNodeId = null;
        this.previousNodeId = null; // Track where we came from
        this.currentRoadId = null; // Track which road we're currently on
        this.progress = 0; // 0 to 1, progress between current and target
        
        this.marker = L.circleMarker([lat, lng], {
            color: '#00ff00',
            fillColor: '#00ff00',
            fillOpacity: 0.8,
            radius: 4
        }).addTo(simulation.map);
        
        this.trail = [];
        this.trailPolyline = null;
        
        this.findNearestNode();
        this.chooseNextTarget();
    }
    
    findNearestNode() {
        let minDistance = Infinity;
        let nearestNodeId = null;
        
        for (const [nodeId, node] of this.simulation.roadNetwork) {
            const distance = this.simulation.calculateDistance(
                [this.currentLat, this.currentLng],
                [node.lat, node.lng]
            );
            
            if (distance < minDistance) {
                minDistance = distance;
                nearestNodeId = nodeId;
            }
        }
        
        this.currentNodeId = nearestNodeId;
        
        // Initialize speed limit from the nearest road's connections
        if (nearestNodeId) {
            const nearestNode = this.simulation.roadNetwork.get(nearestNodeId);
            if (nearestNode && nearestNode.connections.length > 0) {
                // Use the speed limit from the first available connection
                this.currentSpeedLimit = nearestNode.connections[0].speedLimit;
                this.currentRoadId = nearestNode.connections[0].roadId;
            }
        }
    }
    
    chooseNextTarget() {
        if (!this.currentNodeId) return;
        
        const currentNode = this.simulation.roadNetwork.get(this.currentNodeId);
        if (!currentNode || currentNode.connections.length === 0) return;
        
        // Filter out the previous node to avoid immediate reversal
        let availableConnections = currentNode.connections.filter(
            connection => connection.nodeId !== this.previousNodeId
        );
        
        // Filter connections based on allowed road types
        const allowedRoadTypes = this.simulation.getAllowedRoadTypes();
        availableConnections = availableConnections.filter(connection => {
            // Find the road for this connection
            const road = this.simulation.roads.find(r => r.id === connection.roadId);
            if (road) {
                const roadType = this.simulation.getRoadTypeFromOSMHighway(road.osmTags?.highway || road.type);
                return allowedRoadTypes.includes(roadType);
            }
            return true; // Allow if we can't determine the road type
        });
        
        // If no forward connections available (dead end or all filtered out), allow going back
        if (availableConnections.length === 0) {
            availableConnections = currentNode.connections.filter(connection => {
                const road = this.simulation.roads.find(r => r.id === connection.roadId);
                if (road) {
                    const roadType = this.simulation.getRoadTypeFromOSMHighway(road.osmTags?.highway || road.type);
                    return allowedRoadTypes.includes(roadType);
                }
                return true;
            });
            
            if (availableConnections.length === 0) {
                // Still no connections, use any available (ignore filter to prevent getting stuck)
                availableConnections = currentNode.connections;
                console.log('No allowed roads available, ignoring filter to prevent vehicle from getting stuck');
            } else {
                console.log('Dead end on allowed roads reached, allowing reversal');
            }
        }
        
        // Check if this is a true intersection (connections to different roads)
        const uniqueRoads = new Set();
        availableConnections.forEach(connection => {
            uniqueRoads.add(connection.roadId);
        });
        
        const isIntersection = uniqueRoads.size > 1;
        
        let nextConnection;
        
        if (isIntersection) {
            // At an intersection - decide whether to continue straight or turn
            const sameRoadConnections = availableConnections.filter(
                connection => connection.roadId === this.currentRoadId
            );
            const differentRoadConnections = availableConnections.filter(
                connection => connection.roadId !== this.currentRoadId
            );
            
            // 70% chance to continue on same road, 30% chance to turn onto different road
            const shouldTurn = Math.random() < 0.3;
            
            if (shouldTurn && differentRoadConnections.length > 0) {
                // Turn onto a different road
                nextConnection = differentRoadConnections[Math.floor(Math.random() * differentRoadConnections.length)];
                console.log(`Vehicle turning from ${this.currentRoadId} to ${nextConnection.roadId} at intersection`);
            } else if (sameRoadConnections.length > 0) {
                // Continue on same road
                nextConnection = sameRoadConnections[Math.floor(Math.random() * sameRoadConnections.length)];
            } else {
                // Fallback to any available connection
                nextConnection = availableConnections[Math.floor(Math.random() * availableConnections.length)];
            }
        } else {
            // Not at an intersection - prefer continuing straight
            if (availableConnections.length === 1) {
                // Only one choice
                nextConnection = availableConnections[0];
            } else {
                // Multiple choices on same road - prefer continuing in same direction
                if (this.previousNodeId && this.targetNodeId) {
                    // Calculate current direction vector
                    const currentNode = this.simulation.roadNetwork.get(this.currentNodeId);
                    const prevNode = this.simulation.roadNetwork.get(this.previousNodeId);
                    
                    if (currentNode && prevNode) {
                        const currentDirection = {
                            lat: currentNode.lat - prevNode.lat,
                            lng: currentNode.lng - prevNode.lng
                        };
                        
                        // Find connection that continues in most similar direction
                        let bestConnection = availableConnections[0];
                        let bestAlignment = -2; // Range from -1 to 1
                        
                        availableConnections.forEach(connection => {
                            const nextNode = this.simulation.roadNetwork.get(connection.nodeId);
                            if (nextNode) {
                                const nextDirection = {
                                    lat: nextNode.lat - currentNode.lat,
                                    lng: nextNode.lng - currentNode.lng
                                };
                                
                                // Calculate dot product for direction alignment
                                const dot = currentDirection.lat * nextDirection.lat + 
                                           currentDirection.lng * nextDirection.lng;
                                const currentMag = Math.sqrt(currentDirection.lat ** 2 + currentDirection.lng ** 2);
                                const nextMag = Math.sqrt(nextDirection.lat ** 2 + nextDirection.lng ** 2);
                                
                                if (currentMag > 0 && nextMag > 0) {
                                    const alignment = dot / (currentMag * nextMag);
                                    if (alignment > bestAlignment) {
                                        bestAlignment = alignment;
                                        bestConnection = connection;
                                    }
                                }
                            }
                        });
                        
                        nextConnection = bestConnection;
                    } else {
                        // Random choice if direction calculation fails
                        nextConnection = availableConnections[Math.floor(Math.random() * availableConnections.length)];
                    }
                } else {
                    // Random choice for initial movement
                    nextConnection = availableConnections[Math.floor(Math.random() * availableConnections.length)];
                }
            }
        }
        
        // Update positions and tracking
        this.previousNodeId = this.currentNodeId;
        this.targetNodeId = nextConnection.nodeId;
        this.currentRoadId = nextConnection.roadId; // Update current road
        this.currentSpeedLimit = nextConnection.speedLimit; // Track current speed limit
        const targetNode = this.simulation.roadNetwork.get(this.targetNodeId);
        this.targetLat = targetNode.lat;
        this.targetLng = targetNode.lng;
        this.progress = 0;
    }
    
    update(timeMultiplier) {
        if (!this.targetNodeId) return;
        
        // Simulate realistic acceleration and deceleration using road speed limit
        const targetSpeed = this.currentSpeedLimit; // Use current road's speed limit
        if (this.currentSpeed < targetSpeed) {
            this.currentSpeed = Math.min(this.currentSpeed + this.acceleration * timeMultiplier, targetSpeed);
        } else {
            this.currentSpeed = Math.max(this.currentSpeed - this.acceleration * timeMultiplier, targetSpeed);
        }
        
        // Calculate movement based on speed and time multiplier
        // Convert mph to meters per second, then to degrees
        const metersPerSecond = (this.currentSpeed * 0.44704); // mph to m/s
        const deltaTime = (1/60) * timeMultiplier; // 60 FPS with time multiplier
        const metersPerFrame = metersPerSecond * deltaTime;
        
        // Convert meters to degrees (rough approximation: 1 degree ≈ 111,000 meters)
        const degreesPerFrame = metersPerFrame / 111000;
        
        // Calculate total distance to target in degrees
        const latDiff = this.targetLat - this.currentLat;
        const lngDiff = this.targetLng - this.currentLng;
        const totalDistance = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);
        
        if (totalDistance > 0) {
            // Move towards target at calculated speed
            const moveRatio = Math.min(degreesPerFrame / totalDistance, 1.0);
            
            this.currentLat += latDiff * moveRatio;
            this.currentLng += lngDiff * moveRatio;
            
            // Update distance traveled (convert back to miles for stats)
            this.distanceTraveled += metersPerFrame * 0.000621371; // meters to miles
        }
        
        // Update marker position
        this.marker.setLatLng([this.currentLat, this.currentLng]);
        
        // Update trail
        this.updateTrail();
        
        // Check if reached target (closer threshold for faster movement)
        const distanceToTarget = Math.sqrt(
            Math.pow(this.targetLat - this.currentLat, 2) + 
            Math.pow(this.targetLng - this.currentLng, 2)
        );
        
        if (distanceToTarget < 0.0001) { // Much smaller threshold
            this.currentNodeId = this.targetNodeId;
            this.chooseNextTarget();
        }
    }
    
    updateTrail() {
        this.trail.push([this.currentLat, this.currentLng]);
        
        // Keep trail length manageable
        if (this.trail.length > 50) {
            this.trail.shift();
        }
        
        // Update trail polyline
        if (this.trailPolyline) {
            this.simulation.map.removeLayer(this.trailPolyline);
        }
        
        if (this.trail.length > 1) {
            this.trailPolyline = L.polyline(this.trail, {
                color: '#00ff00',
                weight: 2,
                opacity: 0.4
            }).addTo(this.simulation.map);
        }
    }
    
    remove() {
        if (this.marker) this.simulation.map.removeLayer(this.marker);
        if (this.trailPolyline) this.simulation.map.removeLayer(this.trailPolyline);
    }
}

// Initialize simulation when page loads
document.addEventListener('DOMContentLoaded', () => {
    new TrafficSimulation();
});
