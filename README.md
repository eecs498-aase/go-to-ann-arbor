<p align="center"><img src="icon.png" width="128" height="128" alt=""></p>

<h1 align="center">Go To Ann Arbor</h1>

<p align="center">Explore Ann Arbor, Michigan in 3D on foot, by car, by bike or by helicopter.</p>

<p align="center">This is the EECS 498 AASE version. Play it at <a href="https://eecs498-aase.github.io/go-to-ann-arbor/">eecs498-aase.github.io/go-to-ann-arbor</a>. The site is served from this branch, so it changes as <code>main</code> does.</p>

<p align="center"><a href="https://eecs498-aase.github.io/go-to-ann-arbor/"><img src=".github/play-in-browser.svg" width="220" height="48" alt="Play in your browser"></a>&nbsp;&nbsp;<a href="https://lamp.dev/?repo=https://github.com/mrubens/go-to-ann-arbor&amp;from=readme"><img src=".github/open-in-lamp.svg" width="164" height="48" alt="Open in Lamp"></a></p>

## What there is to do

Students in EECS 498 AASE each added a feature to the game in Hackathon 3. This version puts them together as one game.

- To do (J) is the Ann Arbor bucket list: 47 things, one or more for each student's feature, with their name on it. Go takes you straight to one and Route shows you the way. Each pays, and the more you have done, the more everything pays, from Freshman to Legend.
- The card at the top left follows one thing at a time and says what to do next when nothing is on. Starting something ends what you were on before.
- The map (M) has a pin for everything on the list that has a place. A pin opens the list on what is there.
- You (U) has your clothes, your pet, who you play and your garage. The garage sells cars and parts, and a gas station mends a dented one.
- The features work on each other. A witch's card makes one kind of thing pay double for a while. Riders get out when the police are after you. Snow and late nights pay more. The fire truck gets called to burning cars, and its water puts out any it reaches. Your dog finds things to do, your cat makes the cards last, and your ferret finds money.
- Start over, in the menu with three dots, goes back to Main Street or starts a new game.

Who made what, and how the list works, is in [docs/features/bucket-list.md](docs/features/bucket-list.md). The design notes for each feature are beside it.

## Open it in Lamp

[Lamp](https://lamp.dev) is a Mac app that builds apps from a description and changes them as you ask. [Open Go To Ann Arbor in Lamp](https://lamp.dev/?repo=https://github.com/mrubens/go-to-ann-arbor&from=readme) for a copy of your own, to use and to change as you like, with the credits below kept. Or, in Lamp, choose File → Open from GitHub… and paste `https://github.com/mrubens/go-to-ann-arbor`.

## Running it

It's a web page with no build step: serve `Web/` with any static web server and open it in a browser. The AI inside it, and anything it does with other apps or your Mac, goes through Lamp, so a browser shows it without them.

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
- Uses [The Victors, 1914 Victor Records recording](https://commons.wikimedia.org/wiki/File:The_Victors_March_(1914)_-_Victor_17672-A.ogg) by Louis Elbel (composer) and Victor Records, LicenseRef-Public-Domain
- Uses [Rider-Waite-Smith tarot, 1909 printing](https://commons.wikimedia.org/wiki/Category:Rider-Waite_tarot_deck_(Roses_%26_Lilies)) by Pamela Colman Smith and Arthur Edward Waite, LicenseRef-Public-Domain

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

