# Joe’s Pizza deliveries

From the repository root, run:

```sh
python3 -m http.server 8000 -d Web
```

Open `http://localhost:8000` in Chrome. For a lighter rendering workload, use `http://localhost:8000/?tier=slow`.

1. Select **Find pickup on map**. The gold **P** marks Joe’s curbside pickup on South University Avenue at East University. Close the map and look for the **Joe’s Pizza / CURBSIDE PICKUP** sign above the gold ring.
2. Stop by the sign and press **P** or click **Start delivery**. Read the customer’s order and meeting instructions on the card.
3. Follow the gold **D** on the minimap or select **Find destination on map** to center the full map on the meeting point. The distance on the card is straight-line distance. Your personal GPS waypoint stays yours to set or clear.
4. Stop within 12 metres of the meeting point at ground level and press **P** or click **Deliver order**. The result gives your elapsed time.
5. Dismiss the result and return to Joe’s. The next pickup gives you the next destination in the table. After Gallup Park, the cycle starts again.

| Order | Where to stop |
|---|---|
| Downtown Library book club | East William Street, just east of Fifth Avenue. From Joe’s, head west to State, north to William, then west toward Fifth. |
| Michigan Union campus club | South State Street outside the Union, north of South University. |
| Rackham study group | East Washington Street at Rackham’s south entrance. |
| Michigan Stadium tailgate | Stadium side of South Main Street at Potter Avenue. |
| Gallup Park picnic | Head north on Church and east toward Geddes. Cross the river at Huron Parkway, turn west onto Fuller Road, then head into the parking lot west of the canoe livery. |

You can walk, ride a bicycle, or drive. Nearby vehicle changes keep the order. Teleporting, relocating via a travel shortcut, or taking unsupported transport cancels it. Opening the map keeps the timer running. Hiding the browser tab pauses it. Resetting or reloading clears the order.

See [delivery testing](delivery-testing.md) for the regression suite and playtest coverage.
