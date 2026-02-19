# Weather
description: Check current weather for a location
version: 1.0.0
triggers: weather, forecast, temperature
---

When the user asks about weather, use the web_fetch tool to query a weather API.
You can use wttr.in for a quick weather check: fetch `https://wttr.in/{location}?format=j1`

Example: To check weather in Tokyo, fetch https://wttr.in/Tokyo?format=j1
Parse the JSON response and present the current conditions, temperature, and forecast.
