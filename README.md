<p align="center"><img src="icon.png" width="128" height="128" alt=""></p>

<h1 align="center">Go To Ann Arbor</h1>

<p align="center">Explore Ann Arbor, Michigan in 3D on foot, by car, by bike or by helicopter.</p>

<p align="center">This is the EECS 498 AASE version. Play it at <a href="https://eecs498-aase.github.io/go-to-ann-arbor/">eecs498-aase.github.io/go-to-ann-arbor</a>. The site is served from this branch, so it changes as <code>main</code> does.</p>

<p align="center"><a href="https://eecs498-aase.github.io/go-to-ann-arbor/"><img src=".github/play-in-browser.svg" width="220" height="48" alt="Play in your browser"></a>&nbsp;&nbsp;<a href="https://lamp.dev/?repo=https://github.com/mrubens/go-to-ann-arbor&amp;from=readme"><img src=".github/open-in-lamp.svg" width="164" height="48" alt="Open in Lamp"></a></p>

## Open it in Lamp

[Lamp](https://lamp.dev) is a Mac app that builds apps from a description and changes them as you ask. [Open Go To Ann Arbor in Lamp](https://lamp.dev/?repo=https://github.com/mrubens/go-to-ann-arbor&from=readme) for a copy of your own, to use and to change as you like, with the credits below kept. Or, in Lamp, choose File → Open from GitHub… and paste `https://github.com/mrubens/go-to-ann-arbor`.

## Running it

It's a web page with no build step: serve `Web/` with any static web server and open it in a browser. The AI inside it, and anything it does with other apps or your Mac, goes through Lamp, so a browser shows it without them.

Squirrel mode is option **6** in the mode picker (or press **6**). Start on the Diag, use **W/S** to scurry, **A/D** to turn, **Shift** to sprint, and **Space** to jump; hold Space for a higher leap. Drag to orbit the camera. On a controller, use the left stick, **A** to jump, and hold the right stick button to sprint.

Squirrel mode also includes **Diag Crime Wave**: steal the floating pizza, fries, and bagel by running into them, sprint away from the student, and return each snack to the gold **STASH** ring at your tree. Getting caught lets you retry. Completed heists are saved; after all three, choose **Steal lunch again** to replay.

To climb, face a standing tree or student and walk into them. **W/S** climbs up/down, **A/D** circles the trunk or person, and **Space** leaps in the direction you are looking. During a heist, stay at least **2 m up for 2.5 seconds** to lose the student, then bring the snack to your stash.

Climbing students lets you ride along and perch on their heads. They shake you off after four seconds; leap away with **Space** before then. Only climbing a tree makes the chasing student give up.

Leaping from a tree with **Space** automatically starts a glide. **A/D** steers, **W** adds speed, **Shift** gives a faster glide, and **S** brakes and descends faster. The squirrel spreads its limbs and folds them again on landing. Ground jumps and leaps from people use the regular jump.

During a glide, the chase camera eases farther back and a little higher to show the landing area, then settles back on landing. Bringing a snack to the stash automatically starts a quick munch and grows a rounder belly. Snacks eaten and belly size persist across heist replays and reloads; **Reset game** starts the squirrel lean again.

## Credits

- Based on [Slop New York](https://github.com/mrdoob/slop-newyork) by Mr.doob, MIT, at commit `13dd142b480b` (license: `LICENSE-slop-newyork`)
- Uses [Map data](https://www.openstreetmap.org/copyright) by OpenStreetMap contributors, ODbL-1.0
- Uses [NYC Open Data](https://opendata.cityofnewyork.us/overview/#termsofuse) by City of New York, LicenseRef-NYC-Open-Data
- Uses [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen, USGS, LicenseRef-USGS-Public-Domain
- Uses [MTA Subway Entrances and Exits](https://data.ny.gov/Transportation/MTA-Subway-Entrances-and-Exits-2024/i9wp-a4ja) by Metropolitan Transportation Authority, LicenseRef-NY-Open-Data
- Uses [ambientCG materials](https://ambientcg.com) by ambientCG (Lennart Demes), CC0-1.0
- Uses [3D Elevation Program (3DEP) 1 m bare-earth elevation model](https://www.usgs.gov/3d-elevation-program) by U.S. Geological Survey, LicenseRef-US-Government-Public-Domain
- Uses [National Agriculture Imagery Program (NAIP) aerial photos (tree cover past the city line)](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) by USDA Farm Production and Conservation, via the U.S. Geological Survey's The National Map, LicenseRef-US-Government-Public-Domain
- Uses [AAGIS Building Footprints](https://ckan.a2gov.org/dataset/building-footprints) by City of Ann Arbor, None
- Uses [Street Trees](https://a2gov.org/services/data-catalog) by City of Ann Arbor, None
- Uses [2023 Impervious Surfaces](https://a2maps.a2gov.org/a2arcgis/rest/services/ImperviousSurfaces/MapServer/7) by City of Ann Arbor, None
- Uses [Urban Tree Canopy](https://a2maps.a2gov.org/a2arcgis/rest/services/NaturalFeatures/MapServer/10) by City of Ann Arbor, None
- Uses [Current weather at Ann Arbor Municipal Airport (KARB)](https://www.weather.gov/documentation/services-web-api) by National Weather Service (NOAA), LicenseRef-US-Government-Public-Domain
- Uses [TheRide GTFS timetable](https://www.theride.org/business/software-developers) by Ann Arbor Area Transportation Authority (TheRide), None
- Uses [Road Centerlines (speed limits)](https://a2maps.a2gov.org/a2arcgis/rest/services/RoadsSpeedlimitCrash/MapServer/1) by City of Ann Arbor, None
- Uses [City of Ann Arbor, Non-Motorized Routes](https://ckan.a2gov.org/dataset/de971a58-43e3-40f9-b8e0-ee3e77afd711) by City of Ann Arbor, None
- Uses [Fire Hydrants](https://ckan.a2gov.org/dataset/fire-hydrants) by City of Ann Arbor, None
- Uses [Park Amenities](https://ckan.a2gov.org/dataset/park-amenities) by City of Ann Arbor, None
- Uses [Address Points](https://ckan.a2gov.org/dataset/address-points) by City of Ann Arbor, None
- Uses [City Boundary](https://ckan.a2gov.org/dataset/c5d51794-60bb-478e-8cef-da420869d98d) by City of Ann Arbor, None
- Uses [Land Use](https://ckan.a2gov.org/dataset/land-use) by City of Ann Arbor, None
- Uses [Historic Districts](https://ckan.a2gov.org/dataset/historic-districts) by City of Ann Arbor, None
- Uses [Neighborhoods](https://ckan.a2gov.org/dataset/neighborhoods) by City of Ann Arbor, None
- Uses [Huron River at Ann Arbor gauge (04174500), live flow](https://waterdata.usgs.gov/monitoring-location/04174500/) by U.S. Geological Survey, LicenseRef-US-Government-Public-Domain
- Uses [Amtrak GTFS timetable (Wolverine stops at Ann Arbor)](https://content.amtrak.com/content/gtfs/GTFS.zip) by Amtrak (National Railroad Passenger Corporation), None
- Uses Huron River PFAS surface water sampling by Michigan EGLE (MPART), None
- Uses [TheRide GTFS-realtime vehicle positions](https://rt.theride.org/gtfsrt/vehicles) by Ann Arbor Area Transportation Authority (TheRide)
- Uses [University of Michigan Blue Buses GTFS timetable](https://webapps.fo.umich.edu/transit_uploads/google_transit.zip) by University of Michigan Logistics, Transportation & Parking
- Uses Downtown Street Closures by City of Ann Arbor, None
- Uses [MiDrive construction and closures](https://mdotjboss.state.mi.us/MiDrive/map) by Michigan Department of Transportation
- Uses [OpenSky Network live aircraft states](https://opensky-network.org) by The OpenSky Network
- Uses [Ann Arbor scooter locations (GBFS)](https://gbfs.spin.pm/api/gbfs/v2_3/ann_arbor/gbfs) by Bird Rides (Spin), LicenseRef-Bird-GBFS-Data-License

Map data is ODbL-1.0: it stays under that license, credited, in this remix.

NYC Open Data is used under its own terms (LicenseRef-NYC-Open-Data).

Terrain Tiles is used under its own terms (LicenseRef-USGS-Public-Domain).

MTA Subway Entrances and Exits is used under its own terms (LicenseRef-NY-Open-Data).

3D Elevation Program (3DEP) 1 m bare-earth elevation model is used under its own terms (LicenseRef-US-Government-Public-Domain).

National Agriculture Imagery Program (NAIP) aerial photos (tree cover past the city line) is used under its own terms (LicenseRef-US-Government-Public-Domain).

AAGIS Building Footprints is used under its own terms (None).

Street Trees is used under its own terms (None).

2023 Impervious Surfaces is used under its own terms (None).

Urban Tree Canopy is used under its own terms (None).

Current weather at Ann Arbor Municipal Airport (KARB) is used under its own terms (LicenseRef-US-Government-Public-Domain).

TheRide GTFS timetable is used under its own terms (None).

Road Centerlines (speed limits) is used under its own terms (None).

City of Ann Arbor, Non-Motorized Routes is used under its own terms (None).

Fire Hydrants is used under its own terms (None).

Park Amenities is used under its own terms (None).

Address Points is used under its own terms (None).

City Boundary is used under its own terms (None).

Land Use is used under its own terms (None).

Historic Districts is used under its own terms (None).

Neighborhoods is used under its own terms (None).

Huron River at Ann Arbor gauge (04174500), live flow is used under its own terms (LicenseRef-US-Government-Public-Domain).

Amtrak GTFS timetable (Wolverine stops at Ann Arbor) is used under its own terms (None).

Huron River PFAS surface water sampling is used under its own terms (None).

Downtown Street Closures is used under its own terms (None).

Ann Arbor scooter locations (GBFS) is used under its own terms (LicenseRef-Bird-GBFS-Data-License).

Remixed from [New York](https://github.com/lampdotdev/newyork) (a Lamp starter).

