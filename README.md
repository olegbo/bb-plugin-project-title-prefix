# Project Title Prefix

[Русская документация](README.ru.md)

Add the project name to BB chat titles. A project can also supply a short name and an SVG icon.

## Project icon

Put an SVG at `.idea/icon.svg` or `icon.svg` in the project's main folder. BB shows the project icon immediately before the agent icon in the built-in thread list.

The plugin looks for the configured path first, then `.idea/icon.svg`, then `icon.svg`. Paths are relative to the project folder. Icons must be SVG files of at most 2 MiB.

## Optional project configuration

Create `.bb/project-title.json` in the project's main folder:

```json
{
  "shortName": "WEB",
  "icon": "assets/project.svg"
}
```

Both fields are optional. With `shortName`, an existing title like `[Web Application] Fix login` becomes `[WEB] Fix login`. Removing `shortName` restores the full project name on the next check. Updates usually appear within a minute.
