# Central Campus Car Time Trial

**Status:** Implemented; manual play testing pending
**Feature:** A solo car time trial on a fixed Central Campus road route

## Route

- Keep one fixed route about 0.5 miles long on the connected, drivable road network, beginning near the Michigan Union.
- Use the same ordered route on every run: start near the Michigan Union, pass the Diag and Michigan League checkpoint gates, and finish separately near central campus.
- Keep the route as one connected, directed, point-to-point drive. It must not revisit a road junction or segment, cross itself, overlap itself, or double back. Store the route coordinates directly so it remains identical across reloads and browsers.

## Entry and driving

- Mark the start with a prominent yellow circular zone and a persistent checkered flag pin on the minimap and full map. Both use the same course-zone coordinates. Entering the 18 m radius opens an invitation; only a car can start the time trial.
- Explain the approximate route length, selected landmarks, highlighted route and minimap, checkpoint order, boundaries, and finish requirement in the invitation.
- Accepting moves the car to the start line, begins a short countdown, and plays a starting horn.
- Show a bright blue route ribbon, labeled checkpoint gates, tall yellow roadside boundaries, and a separate green finish zone. Keep the route visible on the minimap.
- Mark the finish with a bright green overhead arch and a black-and-white checkered line across the road.
- Let the player forfeit and exit at any time during the countdown or race using Escape or the visible Exit time trial button on the right side of the screen.
- Keep stationary spectators along the sidelines. Exclude ordinary traffic and parked cars from the active route corridor so they do not block the drive.
- Checkpoints must be passed in order. The timer is recorded only after all checkpoints and the finish are reached. Leaving the course, teleporting, or resetting forfeits the attempt.

## Results and records

- There is no opponent, difficulty selection, running mode, or cycling mode in the time trial.
- Show the player's elapsed time on completion and play a brief celebration cue.
- Save completed times locally, fastest first, with the date and car type for each result. Forfeits do not create a time record.
- Keep the course available in every weather and time of day, on every supported device.
- On first load, show a brief announcement that a new race mode is available and that the yellow racing dot on the minimap points to the start zone.

## Manual checks

- Enter the highlighted start zone in a car; confirm the invitation lists a roughly 0.5-mile route and nearby landmarks.
- Drive the route, confirm the minimap shows one continuous non-crossing path, follow the ribbon, pass checkpoint gates in order, and reach the distinct finish zone.
- Confirm the route stays on roads, the tall boundaries are clear, traffic does not block the course, and an out-of-bounds departure forfeits the attempt.
- Confirm a completed time, date, and car type appear in the personal leaderboard and the fixed route remains identical after a reload.
- Confirm the checkered finish line is easy to see and Escape or the on-screen Exit time trial button forfeits and ends an active attempt.
- Check that the start prompt is unavailable outside car mode and the route works at supported viewport sizes.
