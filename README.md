# Halo Cards

Home Assistant dashboard cards. Built for the Sections view on a phone.

![Halo cards in the light: greeting, weather, thermostat, energy, scenes, lights, entity tiles and vehicle](images/preview.jpg)

![The same cards at night](images/preview-dark.jpg)

Each card is standalone: its own element, options and editor. Use any of them without the others. They all load from the one `halo-cards.js` resource.

Numbers, times and dates follow your Home Assistant profile: language, number format (decimal comma or point) and 12- or 24-hour clock.

| Card | Type | Size (columns × rows) |
| --- | --- | --- |
| Energy (EcoFlow Stream) | `custom:halo-energy-card` | 12 × 8 (works from 12 × 5 up) |
| Media (Sonos) | `custom:halo-media-card` | 12 × 6 and up: picture, transport, now playing and volume, with a star button that opens favourites; 12 × 3 to 12 × 4 is one card; 12 × 2 is a single row (layout follows the height) |
| Vehicle | `custom:halo-vehicle-card` | 12 × 4, 12 × 3 |
| Thermostat | `custom:halo-thermostat-card` | 12 × 7 dial, 12 × 2 compact bar |
| Weather | `custom:halo-weather-card` | 12 × 7 today or week, 12 × 2 compact |
| Graph (solar forecast, Agile rates and more) | `custom:halo-graph-card` | 12 × 6 chart, 12 × 2 compact |
| Light (one light) | `custom:halo-single-light-card` | 12 × 2 bar, or 6 × 2 mini (layout follows the width) |
| Lights | `custom:halo-light-card` | any width, height follows the number of lights |
| Entity | `custom:halo-entity-card` | 3 × 2 small, 6 × 3 large (with a graph or gauge) |
| Today | `custom:halo-today-card` | 12 wide; height follows what is showing. 4 boxes across from 640 px wide (wall panel) |
| Title | `custom:halo-title-card` | 12 × 2 greeting or date, 12 × 1 heading |
| Backdrop | `custom:halo-backdrop-card` | 12 × 2 daylight tile, or hidden (no room taken) |
| Services (Uptime Kuma) | `custom:halo-services-card` | full width, height follows the services |
| NSP Media, NSP Media Presets, NSP Light Presets, NSP Thermostat, NSP Energy, NSP Light, NSP Page Header, NSP Section Header, NSP Camera, NSP Services, NSP Flights, NSP Tailwind, NSP Usage | `custom:nsp-…-card` | 12 wide (NSP Light: 6 wide, or 12 for a room), height automatic. For the NSPanel Pro: see [NSPanel Pro cards](#nspanel-pro-cards) |

And four badges for the row at the top of a view (`badges:`): thermostat, gauge, weather and on/off. See [Halo badges](#halo-badges).

## Install (HACS)

1. HACS → ⋮ → **Custom repositories** → add this repository, category **Dashboard**.
2. Install **Halo Cards**, then reload the browser.

Manual: copy `halo-cards.js` from a release to `/config/www/` and add it as a dashboard resource (`/local/halo-cards.js`, type JavaScript module).

## Halo theme

Home Assistant themes in the cards' colours, so Home Assistant's own screens, cards, dialogs and sidebar match them: **Halo - Bloom** (a peach and lilac bloom by day, aurora green and midnight blue at night) and **Halo - Basic** (near white by day, graphite at night). It lives in its own repository so HACS can install them as themes: [themistoapp/halo-theme](https://github.com/themistoapp/halo-theme).

1. HACS → ⋮ → **Custom repositories** → add `https://github.com/themistoapp/halo-theme`, category **Theme**, and install **Halo Theme**.
2. Make sure `configuration.yaml` loads themes (once; restart after adding it):
   ```yaml
   frontend:
     themes: !include_dir_merge_named themes
   ```
3. Run **frontend.reload_themes**, then pick **Halo - Bloom** or **Halo - Basic** under Profile → Theme, mode Auto.

## Halo Energy card (`custom:halo-energy-card`)

EcoFlow Stream card: product image with an LED strip filled to the battery level, four tiles (Solar, Battery, Grid, House) with today's history graph (tap a tile, or the LED strip, to open that entity's history in Home Assistant; the battery tile shows power with the charge % beneath), a background that blooms in proportion to where the power is coming from, a backup reserve slider and a Self-powered / AI mode pill. Default size is 12 × 8 in the Sections view; it also works down to 12 × 5. Short slots lose the picture first, then the tiles tighten, and each tile's graph only uses the space under its text.

```yaml
type: custom:halo-energy-card
name: EcoFlow Stream
solar_power: sensor.solar_power
solar_energy: sensor.solar_energy_today
solar_forecast: sensor.solar_forecast_today
battery_soc: sensor.stream_battery_level
battery_power: sensor.stream_battery_power
grid_power: sensor.grid_power
grid_cost: sensor.grid_cost_today
home_power: sensor.home_power
reserve_entity: number.stream_backup_reserve
mode_entity: select.stream_operating_mode
```

Every entity is optional. Anything missing or unavailable is hidden:

| Missing | Effect |
| --- | --- |
| a tile's power entity | that tile is hidden and the grid re-flows (4 → 2×2, 3 → last tile spans, 2 → stacked, 1 → one tall tile) |
| `battery_soc` | no light bar and no charge % on the battery tile |
| `reserve_entity` / `mode_entity` | slider / pill hidden; the control tile goes when both are gone |
| `solar_energy`, `solar_forecast`, `grid_cost` | the detail line drops that part |
| no history | graph hidden |
| no power entity for a source | no bloom for it |

| Option | Default | |
| --- | --- | --- |
| `name` | `EcoFlow Stream` | Header title |
| `updated_entity` | newest of the above | Entity whose `last_updated` drives the "Updated" chip |
| `mode_self` / `mode_ai` | `Self-powered` / `AI` | Option names on the select. If they don't match, the first two options are used |
| `mode_self_entity` / `mode_ai_entity` | none | Use these instead of `mode_entity` when each mode is its own switch. Tapping a mode turns its switch on (and the other off) |
| `battery_invert` | `false` | Set if positive battery power means charging |
| `grid_invert` | `false` | Set if positive grid power means export |
| `idle_watts` | `10` | Below this a flow reads Idle |
| `history_start_hour` | `7` | Graphs run from this hour to now (last six hours early in the day) |

Power entities may report W or kW (read from `unit_of_measurement`; no unit means W). Hero figures are always shown in W.

## Halo Media card (`custom:halo-media-card`)

Sonos or any media player. Only `entity` is required.

```yaml
type: custom:halo-media-card
entity: media_player.living_room
players:                       # optional: one card for the whole house
  - media_player.kitchen
  - media_player.bedroom
```

- **Background:** two blooms in colours read from the album art, growing with volume (smaller when paused). Idle or off, or artwork with no colour in it (most radio logos), gives a grey bloom. Colours can only be read from artwork Home Assistant serves itself (the usual case); artwork blocked by its host also falls back to grey.
- **Speaker picture:** chosen from the device model (Beam, Arc, Ray, Era 300, One), or set `speaker: beam-sub-mini | era-300 | one | none`, or give your own `image` URL.
- **Shows only what the player supports:** shuffle, previous, next, mute and volume follow the player's features. With `players` set, the title becomes a dropdown to switch player (your choice is remembered per browser) and the other players appear top right as scrollable chips; tap to join or leave the group. `speakers` can limit the chips to a subset. Favourites come from `sensor.sonos_favorites` (enable it under Settings → Devices → Sonos → Entities), narrowed by `favourites_include` or added to with `favourites`.
- **Favourites:** the star in the transport row slides the favourites up as a translucent panel over the bottom of the speaker picture, just above the transport. It is remembered per browser.
- Streams with no duration show "Live". Grouped speakers follow the member that is playing.

## Halo Vehicle card (`custom:halo-vehicle-card`)

Compact car card with a level bar. Every entity is optional.

```yaml
type: custom:halo-vehicle-card
name: M140i
fuel_type: ice            # ice or ev
image_preset: m140i       # none, m140i, e-vivaro (or image: URL)
colour: "#b3262f"         # the background is built from this
level: sensor.m140i_fuel
tank_size: 52             # litres; lets a % sensor show as litres. Petrol is always shown in L when it can be
range: sensor.m140i_range
odometer: sensor.m140i_odometer
lock: lock.m140i
location: device_tracker.m140i
address: sensor.phone_geocoded_location   # optional: the street while away
```

For an electric vehicle use `fuel_type: ev` and `charging: binary_sensor.van_charging` instead of `lock` / `tank_size`.

- **Chip:** in a zone, its name and since when (Home · since 14:05, or the weekday if earlier). Away, the street from `address` (any text sensor with an address, such as the mobile app's geocoded location; the street attribute if it has one, else the first part without the house number), else the distance from home if the tracker has GPS (4.2 mi from Home, in the range's miles or km), else Away · since when. Long streets are cut off to fit. Tap it for the tracker's map. Hidden with no location.
- **Taps:** each figure (fuel or battery, range, odometer) and the bar open that entity's more-info.
- **Bar:** petrol is a red gradient (the figure turns orange at `low_level`, default 20, and red at `critical_level`, default 10). Electric is black or white, orange or red when low, and green and flowing while charging.
- **Status pill:** Locked or Unlocked for petrol, Charging or Not charging for electric. Tap it for the entity's more-info.
- **Layout:** 12 × 4 puts the car above the figures; 12 × 3 puts it on the left.

All cards accept `shadow: false` to turn off the Halo drop shadow (default on).

## Halo Lights card (`custom:halo-light-card`)

Several lights as tiles. Each tile can show a fitting (downlight, pendant, horizontal or vertical light bar) whose opening glows in the light's own colour and brightness, and is dark when the light is off. Tap toggles, drag sideways dims, hold opens the light's more-info.

```yaml
type: custom:halo-light-card
name: Living room
lights:
  - entity: light.pendant
    type: pendant        # downlight | pendant | strip (horizontal bar) | pole (vertical bar) | none
  - entity: light.shelf
    name: Shelf
    type: strip
  - light.lamp           # plain entity id: icon only
show_all_off: true       # "All off" button (default on)
colour: "#ffe3bd"        # glow for lights that report no colour (default warm white)
shadow: true
```

## Halo Light card (`custom:halo-single-light-card`)

One light. The card glows in the light's own colour, bigger with brightness, and the line under the name says what the light is doing in words, with its brightness ("Warm · 80%", "Purple · 45%", "Off"). Two sizes, picked by the width it has:

- **Bar (12 × 2):** the picture or icon (tap toggles), the name and status, and two round buttons: whites and colours. Under them is the brightness track. A button swaps the track for its swatches: **Warmest** (2200 K), **Warm** (2700 K) and **Neutral** (4000 K), or **Red, Orange, Yellow, Green, Blue, Purple** and **Pink**. Picking one sets the light and brings the track back, as do ← and tapping the button again.
- **Mini (6 × 2):** just the picture or icon and the name. Tap toggles, slide sideways to dim.

Holding the picture, icon or mini tile opens the light's more-info. The card only offers what the light can do: a dimmer gets the track and no buttons, an on/off light gets neither, the whites need colour temperature or colour (they are sent as a colour to lights without colour temperature, and kept within the light's range), and the colours need colour. Lights that report no colour glow warm white, or the `colour` you set, and say On.

```yaml
type: custom:halo-single-light-card
entity: light.dining
name: Dining            # default: the light's name
fitting: pendant        # light type: downlight | pendant | lantern (wall lantern) | path (path light) | bar (floor light bar) | bloom (table lamp) | gem (hanging gem bulb) | chandelier | fairy (fairy lights) | string (string lights) | none (default: the icon)
icon: mdi:ceiling-light # any mdi icon, used when there's no fitting picture (default: a bulb)
layout: auto            # auto (default: mini under 240px wide) | compact (the bar) | mini
colour: "#ffe3bd"       # glow for lights that report no colour (default warm white)
shadow: true
```

Older configs keep working: `layout: full` shows the bar, and `presets` is ignored (the editor drops it on the next save).

## Halo Entity card (`custom:halo-entity-card`)

One reading as a tile, laid out like the tiles on the Energy card: a chip with the icon and name, the figure, a line below, and under it a history graph (large tiles), a gauge (any size) or nothing. Each tile is its own card, so you place, reorder and resize tiles in the Sections view like any other card, and Home Assistant's visibility conditions work per tile.

- **Size:** `small` (3 × 2, a quarter of a section) or `large` (6 × 3, half). The card reads the space it is given, so dragging a small tile to six columns wide makes it large. Small tiles never show a graph.
- **Value:** any entity's state, or one of its attributes (a thermostat's humidity, a weather entity's wind speed): the editor lists each with its current reading. Attributes get a unit where one can be told; `unit` and `decimals` override.
- **Icon:** the entity's own, any `mdi:` icon, or your own SVG in `icon_svg` (pasted `<svg>` markup, a 24 × 24 path, or a URL such as `/local/icons/boiler.svg`; black follows the text colour and white follows the card; scripts, event handlers and outside links are removed). `icon_colour` tints it.
- **On/off entities:** switches, lights, binary sensors, input booleans, fans and the like show Home Assistant's own state (On, Open, Detected) and, while on, the disc behind the icon fills orange and the icon turns white. `on_colour` picks another palette colour or any CSS colour; `none` turns the highlight off.
- **Look (`theme`):** `plain` (the card background), `light` (black on white) and `dark` (white on black), which stay as they are at night, and fifteen grainy gradients that go a little deeper at night: `dusk`, `slate`, `ember`, `solar`, `battery`, `grid`, `ocean`, `glacier`, `aurora`, `forest`, `rose`, `plum`, `sunset`, `sand`, `graphite`.
- **Line below:** your own text (`secondary_text`) or another entity (`secondary_entity`, shown as its name then its value).
- **Below the figure (`display`):** `graph`, `gauge` or `none` (the default). Configs from before 0.21 with `graph: true` keep their graph.
- **Gauge (any size):** `gauge_style` is `ring` (the figure inside it; the default), `line` (a bar under the figure) or `semicircle` (the figure in its bowl). It runs from `gauge_min` to `gauge_max`; leave them out and percentages run 0 to 100, number and input_number entities use their own min and max, and anything else uses 0 to 100, so set both for power, temperature and the like. Readings outside the range pin the gauge at the end. `gauge_colour` is a palette name or any CSS colour (default: the icon colour); the fill goes light to deep by day and dark to bright at night, and white on gradients. `gauge_labels: false` hides the min and max under the line and semicircle; `gauge_bands: true` draws each colour rule's stretch faintly along the track. Gauges work on attributes as well as states. Short, wide tiles (6 × 2) put the ring or semicircle beside the figure.
- **Graph (large tiles):** `display: graph` draws the state's history along the bottom, over `graph_hours` (1 to 168, default 24). Up to a day it uses full history; longer periods use Home Assistant's hourly statistics, for sensors that have them. Power, energy and money start from zero, percentages run 0 to 100, and anything else fits its own range; `graph_scale` (`zero` or `range`), `graph_min` and `graph_max` override that. Only numeric states, not attributes.
- **Colours:** `icon_colour` and `graph_colour` are separate. Pick `grey`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple` or `pink` (each has a day and a night shade), or give any CSS colour. On gradients the graph is white.
- **Colour by value:** `colour_rules` recolour the icon and the graph or gauge. The first rule the value meets wins; give `above`, `below`, or both for a band.
- **Actions:** `tap_action` (default: more-info; toggle for on/off entities that can be toggled), `hold_action` and `double_tap_action` (default: nothing), in Home Assistant's usual format: `more-info`, `toggle`, `navigate`, `url`, `perform-action` or `none`, with optional `confirmation`.

```yaml
type: custom:halo-entity-card
entity: sensor.office_co2
name: Office
size: large
display: graph
graph_hours: 24
graph_colour: teal
icon_colour: teal
colour_rules:
  - { above: 1000, colour: red }
  - { above: 800, colour: orange }
secondary_text: Window closed
hold_action: { action: navigate, navigation_path: /dashboard-home/office }
```

```yaml
type: custom:halo-entity-card
entity: sensor.solar_power
name: Solar
size: large
display: gauge
gauge_style: semicircle
gauge_min: 0
gauge_max: 4000
gauge_colour: yellow
secondary_entity: sensor.solar_energy_today
secondary_name: Today
```

```yaml
type: custom:halo-entity-card
entity: climate.hallway
attribute: current_humidity   # an attribute instead of the state
name: Humidity
theme: ocean
icon: mdi:water-percent
```

## Halo Services card (`custom:halo-services-card`)

Your self-hosted services: whether each is up, its response time and uptime, its address and its ports. Services sit in sections, each under the route they share (such as Cloudflare → tunnel → proxy), with a tick or cross on every step. When a step is down, its section says it is cut off and by what, so one broken tunnel doesn't look like ten broken services.

The status comes from [Uptime Kuma](https://github.com/louislam/uptime-kuma) (2.0 or newer) through Home Assistant's own integration: in Kuma, make a key under Settings → API Keys, then add the **Uptime Kuma** integration with Kuma's address and that key. The card never sees the key.

With only `type`, it lists every monitor. To lay it out yourself:

```yaml
type: custom:halo-services-card
sections:
  - name: Public
    address_label: Public            # what the address is called; default "Address"
    host: 192.168.0.10               # makes ports links; https://192.168.0.10 for https ports
    route:                           # optional; each step is a monitor
      - Cloudflare
      - { name: Tunnel, monitor: Cloudflare tunnel }
      - Proxy
    services:
      - name: Blog                   # finds the monitor called "Blog"
        icon: mdi:post               # or a picture: /local/icons/blog.png
        address: blog.example.com
        port: 8001
        links: [{ label: Admin, text: Dashboard, url: blog.example.com/admin }]
  - name: Private
    host: 192.168.0.10
    route:
      - any:                         # either way in will do
          - { when: At home, name: Home DNS }
          - { when: Away, name: Tailscale }
      - Proxy
    services:
      - { name: Photos, group: Media, address: photos.lab.example.com, port: 8010 }
      - { name: Router, group: Network, monitor: false, address: router.lab.example.com }
```

| Service option | |
| --- | --- |
| `monitor` | the monitor's name in Kuma, or its status sensor, when it differs from `name`; `false` when nothing checks it |
| `icon`, `icon_background` | one of Home Assistant's icons or a picture; a colour behind it, for black logos. Without one, the first letter |
| `address`, `port`, `port_note`, `host` | the address and port, both links; a note after the port; a `host` other than the section's |
| `group` | a small heading within the section |
| `links` | more rows, each with a `label`, `text` and `url` |

- **Uptime** shows once you enable each monitor's *Uptime (30 days)* sensor, which Home Assistant leaves off by default. With only *Uptime (1 day)* enabled, it shows 24 hours.
- **"Down for 12 min"** counts from when Home Assistant saw it go down, so it starts again if Home Assistant restarts.
- Tap a service's name for its details in Home Assistant.

For a wall panel, see [NSP Services](#nsp-services).

## Halo Today card (`custom:halo-today-card`)

Today at a glance: a greeting, then boxes for whatever matters right now. Boxes sort themselves: anything **happening now** first (music playing, an event in progress, a cheap Agile slot you're in), then anything that **needs doing** (bins going out tonight, a vehicle running low), then what's **soon** (an event within the hour, bins within 48 hours, rain or a cheap slot within two hours), then the rest in the order you choose. Half-width boxes pair up; one left on its own goes full width. Boxes slide to their new place when the order changes.

| Box | Shows | When |
| --- | --- | --- |
| Calendar | Your next two events, with time left on one that's on now or a countdown to the next, and the rest of the day underneath | Whenever there's something in the next week. Looks ahead to tomorrow once today is done |
| Weather | Now, high and low, and the next 8 hours with the chance of rain | Always, when set |
| Bins | Each bin with days to go. "Out tonight" from 17:00 the day before | Only within 48 hours of a collection |
| Vehicles | Picture, level and range, with Fill up or Plug in | Only below 30%, and not while charging |
| Cheapest Agile slots | The three cheapest half-hours still to come (tonight's in the evening, once tomorrow's rates are out), marked Now, Next or Plunge | Whenever rates are set |
| Now playing | Artwork, track, room and pause | Only while one of your speakers is playing; the one that started last if several are |

Calendars: any calendar in Home Assistant works. Google Calendar and CalDAV (iCloud, Fastmail, Nextcloud) have built-in integrations; for Outlook or any calendar you can share as a link, add the built-in **Remote Calendar** integration and paste its `.ics` address; **Local Calendar** keeps a household calendar in Home Assistant itself.

Bins: a sensor whose state or attributes give the next date works, including [UK Bin Collection Data](https://github.com/robbrad/UKBinCollectionData) (`next_collection`, `days`) and [Waste Collection Schedule](https://github.com/mampfes/hacs_waste_collection_schedule) (`daysTo`), a date helper, or a bin calendar (each bin matches events by `match`, or by its name).

The greeting: 282 lines across 30 situations (bin night, rain on the way, a busy or empty day, a birthday, cheap or negative Agile prices, a low battery, the same song on repeat, Monday mornings, late nights…) in three tones: `polite`, `cheeky` or `rude`. The card collects everything that's true right now, keeps one line for the hour, and shows another when tapped. `watershed: true` keeps Rude for after 21:00 (Cheeky before). Add your own lines per situation in the editor; they can use `{name}`, `{bin}`, `{time}`, `{temp}`, `{event}`, `{mins}`, `{who}`, `{car}`, `{pct}`, `{cheap}`, `{artist}`, `{track}` and `{n}`.

Everything is set in the visual editor: title style, tone, watershed, which boxes and their order, calendars and colours, bins, vehicles, Agile, speakers and your own greetings.

```yaml
type: custom:halo-today-card
header: greeting               # greeting | date | none
greeting: cheeky               # polite | cheeky | rude
watershed: true                # rude only after watershed_from (21:00)
name: Sam                      # optional; defaults to whoever is signed in
boxes: [calendar, weather, bins, vehicles, agile, media]   # which, and their order within a tier
calendars:
  - { entity: calendar.family, colour: "#e0568a" }
  - { entity: calendar.work, colour: "#2f7bff" }
weather: weather.home
bins:
  - { name: Recycling, colour: blue, entity: sensor.recycling_next }
  - { name: Waste, colour: black, entity: sensor.waste_next }
bins_within: 48                # hours before a collection the box appears
bins_out_from: "17:00"
vehicles:
  - { name: M140i, kind: ice, image_preset: m140i, level: sensor.m140i_fuel, range: sensor.m140i_range }
  - { name: e-Vivaro, kind: ev, image_preset: e-vivaro, level: sensor.van_battery, range: sensor.van_range, charging: binary_sensor.van_charging }
low_below: 30
rates_today: event.octopus_energy_electricity_xxx_current_day_rates
rates_tomorrow: event.octopus_energy_electricity_xxx_next_day_rates
agile_slots: 3
media: [media_player.kitchen, media_player.living_room]
greetings:
  - { trigger: binsTonight, tone: any, text: "The bins won't walk themselves, {name}." }
```

## Halo Title card (`custom:halo-title-card`)

The Today card's title on its own. **Greeting**: the date and a greeting that follows the time of day and, with a weather entity, rain, cold, heat and wind, in the same three tones. **Big date**: the day as a big number with the weekday and month. **Section heading**: no card behind it, for labelling a part of the dashboard: a title, a subtitle (plain text or a template) and chips for a few entities.

```yaml
type: custom:halo-title-card
style: heading                 # greeting | date | heading
title: Downstairs
subtitle: "{{ states.light | selectattr('state','eq','on') | list | count }} lights on"
chips: [lock.front_door, { entity: sensor.living_room_temperature, name: Living room }]
```

## Halo Backdrop card (`custom:halo-backdrop-card`)

Paints the background of the view it is on with a sky that follows the sun, behind all the other cards. Nine stages are placed around your sunrise and sunset: night, first light, sunrise, morning, midday, afternoon, golden hour, sunset and dusk. The sky blends between them minute by minute. A warm glow is the sun: it rises at the bottom left, crosses the top and sets at the bottom right, with a cooler glow on the horizon opposite. After dusk an aurora of green over blue drifts across the top until first light. In dark mode every stage is a deep version of itself.

Sunrise and sunset come from Home Assistant's `sun.sun`, so there's nothing to set up. Without it the card uses 06:00 and 18:00.

**Daylight tile** (default): time to sunset and time since sunrise by day, time to sunrise at night, beside the Entity card's semicircle gauge: it fills orange through the day and teal through the night (left out on tiles under about 300 px wide). Tap it for the sun's details. **Hidden**: no tile and no room taken on the dashboard; while editing, it shows as a strip of the sky so you can still pick it.

Put one in each view you want painted. It sets the view's `--lovelace-background`, the same thing a theme's `lovelace-background` sets, and takes it away again when you leave the view. A background chosen in the view's own settings wins over it.

```yaml
type: custom:halo-backdrop-card
show: tile          # tile | hidden
strength: 1         # 0.4 to 1.5: how big and strong the glows are
sun: moves          # moves | fixed (the sun's glow stays top left)
grain: true
name: Daylight      # optional; default Daylight by day and Night after sunset
entity: sun.sun     # optional
```

## Halo Thermostat card (`custom:halo-thermostat-card`)

Nest-style thermostat for any `climate` entity. Tall, it is a dial of fine ticks with the target in the middle and − / + below; short (under about 230px), it becomes a compact bar with the target in the middle, − / + either side, "Now" and humidity under it, and the tick bar along the bottom. The background glows orange while heating and blue while cooling, rising up the card while it works; when the thermostat is on but already at its target the glow lies wide and low along the bottom, so there is no status text. The compact bar has an on/off button in the top right that turns the thermostat off, and back on to the last mode it was in. Temperatures are shown to the nearest 0.5 degrees and the target moves in 0.5 steps (or the thermostat's own step if larger). Presses are sent once you stop tapping. You can also press anywhere on the dial ring, or along the compact tick bar, and drag: the target follows your finger and is sent once when you let go. In heat/cool range mode, − / + move both ends of the range together, and dragging moves whichever end is nearer.

```yaml
type: custom:halo-thermostat-card
entity: climate.hallway
name: Hallway           # optional
hvac_modes: [heat, cool, heat_cool, off]   # modes to show as buttons; leave out for everything the thermostat supports
humidity: sensor.hallway_humidity          # only if the thermostat doesn't report humidity
shadow: true
```

## Halo Weather card (`custom:halo-weather-card`)

Weather for any `weather` entity (built against Met.no). Tick any of **Current** (temperature, condition, details), **Hourly** (the next hours) and **Weekly** (a row per day with a low-to-high bar); each one makes the card taller, and the weekly list trims days to fit a short card. Short (under about two rows, with Current ticked) it becomes a compact card with the next few hours beside it. The background glows amber for sun, blue for rain, indigo at night, grey for cloud. Tap for the entity's more-info.

The forecast is not in the entity any more, so the card subscribes to Home Assistant's hourly and daily forecasts itself and hides whatever the entity doesn't offer. "Feels like" only shows if the entity has `apparent_temperature` (Met.no doesn't).

```yaml
type: custom:halo-weather-card
entity: weather.home
name: Swindon           # optional, defaults to the entity's name
sections: [current, hourly]   # any of current, hourly, weekly
details: [humidity, wind, pressure]   # under Current; up to four of: humidity, wind, pressure, cloud, dew_point, visibility
shadow: true
```

## Halo Graph card (`custom:halo-graph-card`)

Up to four figures across the top, a chart underneath, and a readout along the bottom that appears only while you point at or tap the chart: the time (or the half-hour slot, for bars) and every series' value in its colour. It replaces the Solar Forecast and Agile cards: the editor's **Start from** buttons set it up as either, finding your Agile rate entities and solar power sensor.

- **Series:** each is drawn as a `line` (history, live sensors), a shaded `area` (forecasts) or `bars` (rates). Where the data comes from is found automatically:
  - **History** of any numeric sensor, from midnight (or the start of the chart). Charts longer than a day use Home Assistant's hourly statistics for sensors that keep them.
  - **Lists in an entity's attributes:** Octopus Energy rates (`rates`, in £, shown as pence), Nordpool (`raw_today` and `raw_tomorrow`), Solcast (`detailedForecast`, kW) and Amber (`forecasts`). For anything else set `attribute` and its `start_key`, `end_key` and `value_key`.
  - **The Energy dashboard's solar forecast** (Forecast.Solar and the like): a series with no entity. Add Forecast.Solar to the solar panels in the Energy dashboard first.
- Several entities in one series are joined end to end (Agile's today and tomorrow). Power is shown in kW and energy in kWh, so a forecast and a sensor share an axis. A second unit (pence and kW, say) gets a scale on the right.
- **Colours:** `colour` is one of `grey`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, or any CSS colour. Lines without one use the text colour. Bars take `colour_rules` (the first one the value meets wins), so Agile can be green under 15p and red over 30p. History can be drawn as bars too, averaged over `slot_minutes`.
- **Period:** `day` (midnight to midnight, with a Today / Tomorrow pill once there is data for tomorrow), or `last`, `next` or `around` (either side of now) a number of `hours`, 1 to 168. `fit: true` trims the hours at either end where everything is zero, such as night time for solar. A dashed line marks now.
- **Figures:** up to four, as many as fit. Each is a `calc` on a series over a `window`: `now` (with "until 17:00" for a slot), `next` slot, `lowest` and `highest` (with "at 03:00"), `average`, `total` (power becomes energy) and `remaining` (now to the end of the window). Windows: `period` (the chart's), `today`, `tomorrow`, or `next` `hours`. `compare` shows a total as a percentage of another series so far (generated against forecast), green from 90%. A figure can instead show an `entity`'s state. Each can have an `icon` or `icon_svg` with an `icon_colour`.
- **Compact (12 × 2):** the first figure large, the second beneath it, and a small chart.

```yaml
type: custom:halo-graph-card
name: Agile rates
period: day
series:
  - name: Rate
    entities:
      - event.octopus_energy_electricity_xxx_current_day_rates
      - event.octopus_energy_electricity_xxx_next_day_rates
    style: bars
    colour: yellow
    colour_rules:
      - { below: 15, colour: green }
      - { above: 30, colour: red }
figures:
  - { label: Current, calc: now }
  - { label: Next, calc: next }
  - { label: Lowest, calc: lowest, window: today, icon: mdi:arrow-down, icon_colour: green }
  - { label: Highest, calc: highest, window: today, icon: mdi:arrow-up, icon_colour: red }
```

```yaml
type: custom:halo-graph-card
name: Solar forecast
period: day
fit: true
series:
  - { name: Forecast, source: energy_forecast, style: area, colour: yellow }
  - { name: Actual, entity: sensor.pv_power, style: line }
figures:
  - { label: Generated, series: Actual, calc: total, window: today, compare: Forecast }
  - { label: Remaining, series: Forecast, calc: remaining, window: today }
  - { label: Today, series: Forecast, calc: total, window: today }
  - { label: Tomorrow, series: Forecast, calc: total, window: tomorrow }
```

## NSPanel Pro cards

How they should look and adapt to size is in the [NSP card guidelines](design/nsp-guidelines.html): download the file and open it in a browser.

Cards for the Sonoff NSPanel Pro's 480 × 480 screen. They are always dark, whatever the theme, and kept light for its processor: flat colours, no blur or looping animation, and a redraw only when one of the card's own entities changes. They adapt to their own width, so most also work at half width (6 columns): under 300 px a card shows less rather than smaller, and from 640 px it spreads into two columns or one row. Leave the height on automatic and they are 104 px tall (NSP Media is 216 px, the same as two small ones and the gap), so four small ones fit the screen with 12 px margins, 8 px gaps and Home Assistant's header hidden.

```yaml
type: custom:nsp-media-card
entity: media_player.lounge
name: Lounge            # optional, shown as "Playing on Lounge"
```

```yaml
type: custom:nsp-media-presets-card
entity: media_player.lounge
presets: [Radio 6, Morning Mix, Focus]   # Sonos favourites by name or id; leave out for the first twelve
favourites_entity: sensor.sonos_favorites   # optional, this is the default
```

Four and a bit show at once; swipe sideways for the rest. A tapped preset is outlined in white for 10 seconds, then goes back to grey. Presets can also be written out: `{ name, media_content_id, media_content_type, image }`.

```yaml
type: custom:nsp-light-presets-card
scenes:                 # scenes, scripts or buttons
  - { entity: scene.relax, name: Relax, icon: mdi:sofa }
  - scene.movie
```

A tapped preset turns white for 10 seconds, then goes back to grey: Home Assistant scenes have no on or off to show.

```yaml
type: custom:nsp-thermostat-card
entity: climate.hallway
name: Nest              # optional
ticks: true             # optional, off by default: a temperature scale along the bottom
```

The line under the name shows the mode, Heat or Off: tap it or the name to change it. Only the colour of the target shows what the heating is doing: orange while heating, white when idle and grey when off. The arrows are off while the thermostat is off. Presses are sent once you stop tapping.

It fits any width: at the panel's full width it looks as designed, in a narrower dashboard column the temperature and arrows shrink, and under 300 px the name and mode move on top with the arrows and temperature full width beneath.

With `ticks: true` a scale runs along the bottom from the thermostat's lowest to its highest temperature, with a tick for every half degree. A Nest that moves in half degrees moves one tick at a time; a spa that moves in whole degrees moves two. The tall grey tick is the room (or water), the thick one is the target, and the ticks between them light up while it heats. Slide along the scale to change the target. It takes no extra height, and is left out on cards under 300 px wide. In °F each tick is one degree.

Optional buttons sit in a row underneath, as many as you like:

```yaml
type: custom:nsp-thermostat-card
entity: climate.hot_tub
buttons:
  - { entity: switch.hot_tub_filter, name: Filter }     # a switch, input_boolean or fan: toggles
  - { entity: switch.hot_tub_bubbles, name: Bubbles }
  - entity: lock.hot_tub_panel                          # a lock: locks and unlocks; orange while unlocked
  # - preset: eco                                       # the thermostat's own preset, on and off (Nest eco)
  # - mode: heat                                        # the thermostat's mode, between heat and off
```

| Option | |
| --- | --- |
| `entity` | Any entity. A sensor or binary sensor only shows its state, and a tap opens more-info. Left out with `mode` or `preset`: the thermostat. |
| `mode` / `preset` | Toggle the thermostat between this HVAC mode and off, or this preset and `none`. |
| `name` | The label. Default: the entity's name, the mode or preset, or Locked/Unlocked. |
| `icon` | `filter`, `bubbles`, `lock`, `eco`, `heat`, `power`, or any `mdi:` icon. Default: guessed from the entity (filter, bubbles, lock, eco, heat), else the entity's own icon. |
| `colour` | The colour when on: `blue` (default), `orange`, `green`, `red`, `white` or any CSS colour. Eco defaults to green, heat and unlocked to orange. |
| `tap_action`, `hold_action` | Home Assistant's usual actions. Default: tap toggles, hold opens more-info. |

A button shows its new state as soon as it's tapped, and turning on plays its icon's small change once: the filter cartridge’s pleats and the leaf's vein draw in, the bubbles rise, the lock's shackle lifts. In a narrow column the buttons show icons only. With buttons the card takes three grid rows and resizes to any number: the thermostat and its buttons share whatever height it's given.

```yaml
type: custom:nsp-light-card
entity: light.dining
name: Pendants          # optional
fitting: pendant        # the line icon, below (default: bulb)
icon: mdi:ceiling-light # optional: any mdi icon in place of the fitting
tap_action: { action: toggle }      # optional; default switches the light
hold_action: { action: more-info }  # optional; this is the default
```

One light as a tile, 6 columns wide, so two share a row. The fitting's line icon and the line along the bottom take the light's own colour, and the brightness shows top right. Tap switches, slide sideways to dim, hold for more-info. When a light comes on, a soft glow in its colour fades in from where that fitting really gives light (below a pendant's open bottom, in front of a Bloom's lens, along a strip), stronger the brighter it is.

Fittings:

| Fitting | Icon | Glows |
| --- | --- | --- |
| `bloom` | Hue Bloom: round head tilted back on a small foot | in front of the lens |
| `gem` | Nanoleaf outdoor gem bulb, crystal cut | the whole bulb |
| `fairy` | fairy lights: drop bulbs on a draped wire | at each bulb |
| `cylinder` | tall, narrow tube pendant | below its open bottom |
| `downlight` | flush downlight, seen from below at an angle | the lens and around it |
| `hudson` | chandelier with straight arms and a fabric shade on each | through each shade |
| `stick` | floor light bar on a small round base (Nanoleaf) | all along the bar |
| `strip`, `strip_v` | hidden LED strip, horizontal or vertical | washing down, or either side |
| `path` | round wall or step light, flat edge two-thirds down | below the edge |
| `bulb`, `spot`, `pendant`, `lantern`, `chandelier`, `string` (festoon) | | where each gives light |

Older names still work: `bar` and `pole` give `stick`, `tape` gives `strip`, `lamp` gives `bloom`, `spotlight` gives `spot`. The icons use two line weights on Home Assistant's 24 px grid: 1.6 for the outline, 1 for inner detail, so they sit beside its own icons.

```yaml
type: custom:nsp-light-card
name: Kitchen           # the room's heading, with how many are on and All off; leave out for no heading
lights:
  - { entity: light.kitchen_bar, name: LED bar, fitting: strip }
  - { entity: light.kitchen_spots, name: Spotlights, fitting: spot }
  - light.kitchen_pendants
```

A room is the same tiles two to a row, 12 columns wide, under a heading. **All off** shows while any are on. Each light in a room takes its own `tap_action` and `hold_action` too.

### Page header

`custom:nsp-page-header-card` goes at the top of a page: a large title, the time and date, and a few statuses. It has no card behind it, and its text follows the dashboard's theme, light or dark.

```yaml
type: custom:nsp-page-header-card
name: Home
statuses:
  - lock.front_door                       # any entity on its own
  - entity: sensor.hallway_temperature
    warn_below: 16                        # amber below this; warn_above too
  - entity: sensor.washing_time_left
    icon: mdi:washing-machine
    hide_when: "0"                        # leaves it out while the state is any of these, separated by commas
  - entity: vacuum.downstairs
    warn_when: "error"                    # amber while the state is any of these
    colour: blue                          # otherwise this colour
    tap_action: { action: navigate, navigation_path: /lovelace/cleaning }
```

- **Width:** it fills its section. To run it across the whole page, put it in a section of its own at the top and set that section's width to the view's number of columns (`column_span` in YAML).
- **Fit:** statuses stay on the title's line. As many show as fit, in your order, and one that is amber goes first: usually two or three on the panel, and all of them on a wide screen.
- **Amber by itself:** unlocked locks, open doors and windows, leaks, smoke and problems, and batteries under 20%. Your own amber settings replace these. A locked lock is green.
- **Tap** opens the entity's details, unless you set `tap_action`. `hold_action`, `attribute`, `unit` and `decimals` work as in the section header.

### Section header

`custom:nsp-section-header-card` is a slim heading on one 44 px line, for any group of cards. Only a name is needed; beside it you can add up to three readings, each any entity with its own icon, and a pin for a switch.

```yaml
type: custom:nsp-section-header-card
name: Garden
items:                                   # optional, three at most
  - sensor.garden_temperature            # the entity's own icon and state
  - entity: lock.shed
    icon: mdi:shed                       # optional
    colour: green                        # optional; for something on or off, its colour while on (default orange)
    tap_action: { action: toggle }       # optional; default more-info
  - binary_sensor.garden_motion          # a motion or occupancy sensor says "Now", then "12 min", "3 h"
override: switch.garden_lights_hold      # optional, the pin: lit while the switch is on
```

An item also takes `attribute`, `unit`, `decimals`, `name` (for screen readers) and `hold_action`. Motion, occupancy and battery sensors get their own drawings unless you set an `icon`. On a narrow card fewer readings show, so the name fits.

This card was called NSP Area (`custom:nsp-area-card`) until 0.51.0. The old name still works, so there's nothing to change on dashboards that use it.

A room of lights can have the same heading: add `items`, `motion`, `battery` or `override` to an NSP Light room and it takes this heading in place of "3 on" and All off. `motion` and `battery` are the original way to add those two sensors, and work on both cards:

```yaml
type: custom:nsp-light-card
name: Hallway
motion: binary_sensor.hallway_motion     # "Now" (in warm) while it sees someone, then "12 min", "3 h", "2 d"
battery: sensor.hallway_motion_battery   # a percentage, or a binary low-battery sensor; orange under 20%
override: switch.hallway_override        # keeps the lights on whatever your motion or button automations do
lights: [light.hallway]
```

These three have their own tap and hold, in Home Assistant's usual action format (the editor has an action picker for each):

| Part | `…_tap_action` default | `…_hold_action` default |
| --- | --- | --- |
| `motion` | more-info | nothing |
| `battery` | more-info | nothing |
| `override` (the pin) | toggle the switch | more-info |

So `override_hold_action: { action: navigate, navigation_path: /dashboard/automations }` or `motion_hold_action: { action: more-info, entity: binary_sensor.other }` work as you'd expect. Holding the room's name switches all its lights off. The time since motion counts up by itself (it is redrawn every 30 seconds); it comes from when Home Assistant last saw the sensor change, so straight after a restart it counts from the restart.

### Number plates

`custom:nsp-plates-card` lists the last few number plates UniFi Protect read, newest first: the plate, your name for it, and how long ago. Plates you've named show on yellow, like a UK plate; any other plate is outlined, with "Unknown". A car that arrives while the card is showing lights its row up once.

```yaml
type: custom:nsp-plates-card
entity: event.driveway_vehicle    # the plate camera's "Vehicle" event entity, from the UniFi Protect integration
entities: [event.gate_vehicle]    # optional, more plate cameras in the same list
name: Driveway                    # optional; defaults to the camera's name
count: 5                          # optional, how many cars to list (default 5)
plates:                           # optional; spaces and capitals are ignored when matching
  AB12 CDE: Sam’s car
  CD34 EFG: Mum
tap_action: { action: more-info } # optional, the default; opens that camera's Vehicle entity
```

Each row also shows the vehicle's type as one of Home Assistant's icons, in the car's colour, when Protect detects them. Plates you haven't named say what Protect saw, such as "Red SUV", in place of "Unknown". Black cars are drawn dark grey so they don't vanish on the dark card; with no colour the icon is grey, and with no type it is a plain car.

| Protect type | Icon |
| --- | --- |
| sedan | `mdi:car-side` |
| hatchback | `mdi:car-hatchback` |
| SUV, estate | `mdi:car-estate` |
| pickup | `mdi:car-pickup` |
| van | `mdi:van-utility` |
| people carrier | `mdi:van-passenger` |
| truck (lorry) | `mdi:truck` |
| bus | `mdi:bus-side` |
| motorcycle | `mdi:motorbike` |
| bicycle | `mdi:bicycle` |
| anything else | `mdi:car-side` |

Swap any of them with `vehicle_icons`, using another `mdi:` icon or your own single-colour SVG, which takes the car's colour too:

```yaml
vehicle_icons:
  suv: mdi:jeepney
  hatchback: /local/icons/1-series.svg
```

No webhook is needed. Home Assistant's UniFi Protect integration gives each camera with smart detection a Vehicle event entity, and when Protect reads a plate it fires with a `license_plate` attribute. The cars before the card opened come from Home Assistant's history (the last week; set `hours` to change it), so the integration must be recorded, as it is by default. If a car shows in Protect but never here, check that the camera has vehicle detection and licence plate recognition turned on in Protect, and that Home Assistant is up to date: older versions had a "License plate detected" sensor instead, which this card doesn't read.

### NSP Camera

`custom:nsp-camera-card` shows a camera with what it last detected underneath: a person, a vehicle, or any trigger you choose, and how long ago. It takes a still once a minute, which is light on the panel; the button in the corner shows when it was taken and gets a new one. Tap the picture for live video, and again to stop; hold it for Home Assistant's own camera view.

```yaml
type: custom:nsp-camera-card
cameras:
  - camera.driveway                 # its own detection sensors are found for you
  - entity: camera.front_door
    name: Front door
    triggers:                       # or choose them
      - binary_sensor.front_door_person_detected
      - event.front_door_doorbell
      - { entity: lock.front_door, state: unlocked, name: Unlocked, icon: mdi:lock-open, colour: green }
plates:                             # optional, names a vehicle whose plate UniFi Protect read
  AB12 CDE: Sam’s car
```

With one camera, `entity`, `name` and `triggers` can sit at the top level instead of `cameras`.

- **Triggers:** left out, the card uses the person, vehicle, animal, package and doorbell sensors on the camera's own device, or motion if it has none of those. That covers UniFi Protect and other integrations that name their sensors the same way. `triggers: []` shows none. Each shows once, with the last time it went off, latest first. Tap one for its history.
- **Your own triggers:** any entity works. `state` is the state that counts (default `on`), or a list of them. For an event entity it is the event types that count (default all). `name`, `icon` and `colour` are optional.
- **Several cameras:** tabs along the top switch between them. When one triggers, the card turns to it for a minute (or for as long as it is still detecting), then goes back to the one you chose. An orange dot marks any that are detecting now.

| Option | Default | |
| --- | --- | --- |
| `layout` | `large` | `large` is three slots with the whole 16:9 picture; `tile` is two slots, cropped top and bottom, with times only under the icons |
| `fit` | `cover` | `contain` shows the whole picture with bars, for tall doorbell cameras |
| `count` | 4 | triggers to show |
| `hours` | 72 | how far back to look for the last time each went off |
| `refresh` | 60 | seconds between stills |
| `live_seconds` | 60 | seconds of live video after a tap; 0 plays until you tap again |
| `auto_focus`, `focus_seconds` | `true`, 60 | turning to the camera that has just triggered |
| `tap_action`, `hold_action` | live video, more-info | in Home Assistant's usual action format |

Pictures and video pause while the screen is off or another view is open. Live video is Home Assistant's own player, without sound.

### NSP Services

`custom:nsp-services-card` is the [Halo Services card](#halo-services-card-customhalo-services-card) for the panel: how many are up, the routes in, and a short list with anything down first. It takes the same `sections`.

```yaml
type: custom:nsp-services-card
count: 4                              # services to list
favourites: [Home Assistant, Photos]  # which, when nothing is down
routes: true                          # optional, the default
tap_action: { action: more-info }     # optional, the default
sections: []                          # as in the Halo Services card; leave out for every monitor
```

### NSP Usage

`custom:nsp-usage-card` shows your gas use a day as bars, in kWh or money, with the average and the total. It matches the usage card of the [EDF integration](https://github.com/themistoapp/ha-edf-kraken). Tap a day for its figure. Today is paler, as it isn't over.

```yaml
type: custom:nsp-usage-card
entity: sensor.gas_usage_today    # optional; HomeLab's gas meter by default, or the one in your Energy dashboard
cost: sensor.gas_cost_today       # optional; the cost the Energy dashboard uses by default
name: Gas use                     # optional, the default
standing: true                    # false leaves the standing charge out of the money
days: 7                           # 3 to 31
unit: use                         # or cost, to start in money; the switch remembers your choice on each device
colour: blue                      # orange, green, purple, pink, teal, yellow or any CSS colour
```

- **Best with HomeLab:** the gas meter in [HomeLab](https://github.com/themistoapp/ha-halo-homelab) reads Hildebrand Glow's dated half-hourly readings, with up to 13 months of history. The card finds it by itself, so leave `entity` and `cost` out.
- **Any other meter:** it draws Home Assistant's long-term statistics, the same as the Energy dashboard. They only go back to when Home Assistant started recording the sensor, and a reading counts on the day it arrived, not the day the gas was used.
- **Cost:** without a cost, there is no switch. With HomeLab's gas meter, the money includes the standing charge, drawn as the grey foot of each bar.
- **Title bar:** when new data arrived, with a red cross when the sensor has no reading. With HomeLab, tap or hover for how far the data reaches; with other sensors, a restart of Home Assistant counts as new data.

### NSP Flights

`custom:nsp-flights-card` shows how your own ADS-B receiver is doing: a tick each for the receiver and the FR24 feeder, aircraft now and today, aircraft an hour over the last 24 hours, the radio's own figures.

Point at or tap the ticks for how long the receiver has been up, or why something has stopped.

It needs the [HomeLab integration](https://github.com/themistoapp/ha-halo-homelab). Add your receiver there, then add this card and choose the receiver's *Aircraft* sensor. Gain, processor use, dropped samples, tuning error and the FR24 feeder need HomeLab 0.4.0; for the feeder, choose **Reconfigure** on the receiver there and enter the feeder's address. Everything here can be set in the card's editor.

```yaml
type: custom:nsp-flights-card
entity: sensor.ads_b_receiver_aircraft
distance: mi                      # optional; mi (default), km or nm
graph: true                       # optional, the default; the last 24 hours
show: [signal, noise, gain, strong, messages, range, furthest, cpu]   # optional, the default; below
receiver_name: Ultrafeeder        # optional, the default; the name beside its tick
services: [Other feeder]          # optional; Uptime Kuma monitors to list along the bottom, with their uptime
tap_action: { action: url, url_path: "http://192.168.0.10:8080" }   # optional; opens your map
```

`show` takes any of these, in the order you give them. Any the receiver doesn't publish are left out.

| | |
| --- | --- |
| Radio | `signal`, `noise`, `snr` (signal over noise), `peak`, `strong` (share of signals that are too strong), `gain`, `ppm` (tuning error) |
| Receiver | `messages` and `positions` a second, `cpu`, `dropped` (samples lost in the last 15 minutes), `since` (how long it has run) |
| Reach | `range` (last 15 minutes), `furthest` (today), `best` (since it started), `record` (ever), `located` (aircraft with a position) |
| Aircraft | `closest`, `highest`, `fastest`, `military`, `helicopters`, `common` (commonest type), `busiest` (hour today), `new_types` |

If the receiver stops, its tick turns into a red cross and the old figures go. An aircraft squawking 7500, 7600 or 7700 adds a red line.

### NSP Tailwind

`custom:nsp-tailwind-card` shows your Tailwind LED boards: which are online, what each is showing (its own picture, updated once a minute), how many cards are in its deck, firmware, running time and Wi-Fi strength. The tick in the title bar is green while any board is online; point at or tap it for the server's uptime and version. A board that has dropped off says when it was last seen. Tap a board for its details.

It needs the [HomeLab integration](https://github.com/themistoapp/ha-halo-homelab) with Tailwind and its diagnostics token added. It finds the server and boards by itself. The pictures need HomeLab 0.3.0 or later; without one, the panel shows the number of cards instead.

```yaml
type: custom:nsp-tailwind-card
boards: [Kitchen, Hall]   # optional; which to show, in this order. All by default, online first
server: true              # optional, the default; the server's uptime and version behind the tick
```

`name` changes the heading, `device` picks a server if you have more than one, and `tap_action` replaces what tapping a board does.

### NSP Energy

`custom:nsp-energy-card` shows an EcoFlow STREAM battery: its picture with the light strip filled to the charge, the charge as the main figure, what it is doing, and solar, grid and house power. It takes the same entities and options as the [Energy card](#halo-energy-card-customhalo-energy-card), so you can copy that card's YAML and change the `type`.

```yaml
type: custom:nsp-energy-card
name: EcoFlow
battery_soc: sensor.stream_battery_level
battery_power: sensor.stream_battery_power
solar_power: sensor.solar_power
grid_power: sensor.grid_power
home_power: sensor.home_power
reserve_entity: number.stream_backup_reserve
mode_entity: select.stream_operating_mode
```

- The strip is green while charging or idle, white while supplying the house, and amber at or below the backup reserve.
- A pill along the bottom switches between Self-powered and AI. The **Reserve** pill beside it opens a slider over the foot of the card, so the card stays the same size. It closes with **Done**, or by itself after 10 seconds.
- Tap a reading, the charge or the picture for its history.
- Power is in watts up to 999 W, then in kW.
- Every entity is optional and missing ones are left out. `battery_invert`, `grid_invert`, `idle_watts`, `mode_self`, `mode_ai`, `mode_self_entity` and `mode_ai_entity` work as on the Energy card. Its graphs, energy totals, cost and "Updated" time are not shown here.
- The title bar says what the battery is doing.
- It is 328 px tall. Under 300 px wide the picture is smaller and the readings go underneath.

### NSP Entity

`custom:nsp-entity-card` shows one reading in the NSP style, with the Halo Entity card's options for the value: any entity's state or an attribute, `unit`, `decimals`, `icon` and `name`.

| `layout` | Size | What's in it |
| --- | --- | --- |
| `row` (default) | one slot, full width | icon, name and up to three secondary readings on the left, the figure on the right, the bar along the bottom |
| `tile` | two slots | the figure large, secondary readings top right, the bar under it and the history graph across the bottom |
| `half` | one slot, half width | name, figure, and a mini graph beside it or the bar under it, plus one secondary reading |

Everything beyond the figure is optional:

- **Bar:** `bar: line`, `segments` (ten battery-style cells) or `dot` (a dot on a scale). It runs from `min` to `max`; leave them out and percentages run 0 to 100, number entities use their own range and anything else 0 to 100. `target` adds a tick, such as a set point.
- **Markers:** `markers` puts ticks on the bar at set points, each from an `entity` (or its `attribute`) or a fixed `value`, so they follow changes such as a battery's charge limits. Each takes an optional `name` and `colour` (default grey), and `zone: below` or `zone: above` hatches the bar under or over it, leaving the usable range clear.
- **Graph:** `graph: true` on a tile or half tile draws the last `graph_hours` (default 24, up to 168) of history, ending in a dot at the current reading. `min` and `max` pin its scale too.
- **Secondary readings:** `secondary` lists other entities, as plain ids or with `name` and `attribute`.
- **Colour:** `colour` is a palette name (`orange`, `teal`, `blue`, `yellow`…) or any CSS colour, for the icon, bar and graph. `colour_rules` change it by value; the first rule that matches wins.
- **Actions:** `tap_action` (default more-info), `hold_action` and `double_tap_action`.

The bar slides to each new reading and the graph's end dot moves with it; nothing loops.

```yaml
type: custom:nsp-entity-card
entity: sensor.office_co2
layout: tile
graph: true
bar: dot
min: 400
max: 1400
target: 1000
colour: teal
colour_rules:
  - { above: 1000, colour: orange }
secondary:
  - sensor.office_temperature
  - { entity: sensor.office_humidity, name: Humidity }
```

```yaml
type: custom:nsp-entity-card
entity: sensor.ecoflow_battery_level
bar: segments
colour: green
markers:
  - { entity: number.ecoflow_min_discharge_level, name: Min, zone: below }
  - { entity: number.ecoflow_backup_reserve_level, name: Reserve, colour: blue }
  - { entity: number.ecoflow_max_charge_level, name: Max, zone: above }
```

### NSP Weather station

`custom:nsp-weather-card` shows your weather station as an icon and a figure for each reading, with a tick in the title bar while it is reporting. Point at or tap the tick for how the station itself is doing. Each reading comes from its own sensor, so any station's integration works. Every one is optional, and one you leave out takes no space.

| Shows | Options |
| --- | --- |
| Temperature, with today's high and low | `temperature`, `temperature_high`, `temperature_low` |
| Humidity | `humidity` |
| Pressure, rising, falling or steady | `pressure`, `pressure_trend` (text such as `steady`, or a change such as `+0.4`) |
| Wind, where it comes from, and an arrow showing which way it blows | `wind_speed`, `wind_direction` (degrees, 0 = north, or text such as `SW`) |
| Gust | `wind_gust` |
| Rain today, and the rate while it is raining | `rain_today`, `rain_rate` |
| Behind the tick: how long the station has run | `uptime` (a duration, or the time it started) |
| Behind the tick: its Wi-Fi signal | `wifi` (in dBm) |
| Behind the tick: when it last sent a reading | `last_reading` |
| Behind the tick: the software it runs | `version` |

With a station from the [HomeLab integration](https://github.com/themistoapp/ha-halo-homelab), the high, low, trend, last reading, uptime, Wi-Fi and version are found from its temperature sensor. If the station stops, the tick turns into a red cross. Tap a reading for its sensor's details.

```yaml
type: custom:nsp-weather-card
temperature: sensor.weather_station_temperature
humidity: sensor.weather_station_humidity
pressure: sensor.weather_station_pressure
wind_speed: sensor.weather_station_wind
wind_direction: sensor.weather_station_wind_direction
wind_gust: sensor.weather_station_gust
rain_today: sensor.weather_station_rain_today
rain_rate: sensor.weather_station_rain_rate
```

### Halo Update

`custom:halo-update-card` keeps one thing up to date from one slot: Halo Cards itself by default, or any update entity you give it, such as an integration from the Marketplace (every repository it installs gets one), an add-on or Home Assistant. Use one card per item.

```yaml
type: custom:halo-update-card    # Halo Cards itself; it finds its update entity on its own
```

```yaml
type: custom:halo-update-card
entity: update.edf_update        # any update entity
name: EDF                        # optional; the update's own title otherwise
```

| It shows | Tap the button to |
| --- | --- |
| a green tick, "1.4.0 · up to date" | **Check**: fetch the repository from GitHub now, like the Marketplace's own *Update information* |
| blue, "1.5.0 is out · you have 1.4.0" | **Update**: install it |
| blue, "Installing…", with a line along the bottom | (wait) |
| orange, "0.40.0 installed · this screen runs 0.39.0" (Halo Cards) | **Reload**: this screen loads the new cards |

For Halo Cards the card knows which version the screen it's on has loaded, so Reload shows on every screen still running the old cards until each is reloaded; with the Browser Mod integration an **All screens** button refreshes them all at once. The card doesn't restart Home Assistant for you: if an integration's update needs one, Settings → Repairs says so. Hold the card for the update's details.

Checking a Marketplace item needs an admin user; if the screen is signed in as someone else, the card says so.

## Halo badges

Four badges for the `badges:` row above a view's first section, at Home Assistant's own badge size (a 36px pill). Add them from the badge dialog (**+ Add badge**, then search Halo); each has a visual editor. They take the Entity card's looks (`theme`: plain, light, dark, or a gradient: dusk, slate, ember, solar, battery, grid, ocean, glacier, aurora, forest, rose, plum, sunset, sand, graphite), and these options too:

- `name`: defaults to the entity's name.
- `show_name: false` hides the small name line. A badge with only a name beside its dial or ring becomes a round 36px badge.
- `shadow: false` drops the soft shadow.
- `tap_action`, `hold_action`, `double_tap_action` are Home Assistant's standard actions. By default a tap opens more-info (the on/off badge toggles), and a hold opens more-info.

Colour rules work as on the Entity card: the first rule the value meets sets the colour, with `above`, `below` or both. Here a rule with neither catches everything left, so a list can end with "otherwise".

### Thermostat badge (`custom:halo-thermostat-badge`)

A mini dial with the thermostat card's ticks round 270°, a thicker tick at the room temperature and the room temperature in the middle. With a `climate` entity it follows the thermostat card. While heating or cooling, the ticks between the room and the target light and a bloom rises from the bottom edge in orange or blue. On but at the target, the bloom lies wide and low and the target tick shows. Off, there is no bloom and no target. Heat/cool ranges show both setpoints. The badge's bloom is softer than the card's. Set `bloom_colour: temperature` to colour it by the room temperature instead, using the colour rules.

It also takes a temperature sensor. That has no target, and its bloom lies low in the colour of the reading's band. With no rules, the bands are blue below 18°, yellow below 20°, orange below 22° and red above.

```yaml
type: custom:halo-thermostat-badge
entity: climate.hallway          # or a temperature sensor
bloom_colour: action             # action (heat/cool, as the card) | temperature
colour_rules:                    # optional; for sensors and bloom_colour: temperature
  - below: 18
    colour: blue
  - below: 21
    colour: yellow
  - colour: red
min: 10                          # sensors only: the dial's range (default 10 to 30)
max: 30
```

### Gauge badge (`custom:halo-gauge-badge`)

Any number between a min and max as a small ring. `inside: value` puts the reading in the ring with the name beside it. `inside: icon` puts the icon in the ring, with the name and reading beside it. No bloom.

```yaml
type: custom:halo-gauge-badge
entity: sensor.office_co2
attribute: current_humidity      # optional: an attribute instead of the state
min: 400                         # default 0 (or a number entity's own min)
max: 2000                        # default 100
inside: value                    # value | icon
icon: mdi:molecule-co2           # inside: icon; defaults to the entity's own icon
colour: grey                     # when no rule matches
decimals: 0                      # optional
colour_rules:
  - below: 800
    colour: green
  - below: 1200
    colour: yellow
  - colour: red
```

### Weather badge (`custom:halo-weather-badge`)

One badge with three things it can show. `now` is the temperature, with the conditions as the icon. `sun` is the time of whichever comes next, sunrise or sunset, from `sun.sun`, and needs no weather entity. `rain` is today's chance of rain from the forecast (today's daily figure, else the highest of today's remaining hours), with a drop that fills to match.

```yaml
type: custom:halo-weather-badge
entity: weather.home
show: now                        # now | sun | rain
```

### On/off badge (`custom:halo-boolean-badge`)

Any entity that is on or off: lights, switches, helpers, doors (open counts as on), people (home counts as on). Off stands proud of the dashboard. On is pressed in, with the same well and inner shadow as the thermostat card's heat button. Each state can take a colour: a palette name or your own colour tints the badge, and a gradient name fills it. A tap toggles lights, switches, fans, covers and helpers, and opens more-info for anything else.

```yaml
type: custom:halo-boolean-badge
entity: light.lamp
icon: mdi:lamp                   # optional, defaults to the entity's own icon
on_colour: ember                 # a palette colour, a gradient, or your own (e.g. "#e8a33d")
off_colour: none
```

## Development

```sh
npm install
npm run dev      # mock Home Assistant at /dev/index.html
npm test
npm run build    # dist/halo-cards.js
```

Tag `vX.Y.Z` to publish a release; the workflow attaches `halo-cards.js`.

The README pictures are the harness scenes `readme-1` to `readme-3` (`/dev/index.html?scene=readme-1&now=11:30&bg`, add `&dark` for night), shot at 2x and set side by side in `images/`.
