## See the project in every chat title

A chat named `Fix the login redirect` in the Web App project becomes `[Web App] Fix the login redirect`. You can see the project even when the sidebar is sorted by activity.

## How it works

The plugin keeps the title BB generated or you wrote by hand and adds the project name in square brackets. It updates saved titles when enabled, including archived and hidden chats. It checks for new or changed titles about once a minute. A chat that stays untitled shows just the project name in brackets.

## Project icons and short names

The sidebar shows the project icon before the agent icon. The plugin looks for `.idea/icon.svg`, then `icon.svg` in the project folder. In an optional `.bb/project-title.json`, set `icon` to override the SVG path or `shortName` to use a shorter title prefix. Project names, short names, and chat titles keep their original writing system.

Disable the plugin to stop future updates. Prefixes already saved stay in the titles.

## Requirements

Requires BB 0.52 or later and Plugin SDK 0.6.255 or later. Adding prefixes uses BB's project and chat records. The plugin needs no separate account, API key, or external service.
