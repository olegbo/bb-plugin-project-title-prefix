# Project Title Prefix

[Русская документация](README.ru.md)

Add the project name to BB chat titles. A project can also supply a short name and an SVG icon.

## Where the title comes from

The plugin reads the current chat title and the project name from BB. For the title text, the only file it reads from the project folder is `.bb/project-title.json`.

If that file sets `shortName`, the prefix comes from it: `[WEB] Fix login`. If the file is missing or `shortName` is unset, the plugin uses the full project name from BB. Files such as `package.json` and `README` are not read for the title.

A chat with no title waits for BB to generate a name from the first message. If the title still does not appear, the chat keeps only the prefix in square brackets.

The icon next to the title is read separately, see below.

## Project icon

Put an SVG at `.idea/icon.svg` or `icon.svg` in the project's main folder. BB shows the project icon immediately before the agent icon in the built-in thread list.

The plugin looks for the SVG in this order:

1. The path from the `icon` field in the config.
2. `.idea/icon.svg`.
3. `icon.svg` in the project root.

Paths are relative to the project folder. Icons must be SVG files of at most 2 MiB.

## Optional project configuration

`.bb/project-title.json` is optional. It can contain two fields, and both are optional as well. An empty object `{}` is valid.

```json
{
  "shortName": "WEB",
  "icon": "assets/project.svg"
}
```

### `shortName`

A short name for the chat prefix. After trimming spaces, the string must be 1 to 24 characters, with no `[`, `]`, or control characters. Any writing system is allowed: `WEB`, `САЙТ`, `WB Mobile`.

With this field, a title like `[Web Application] Fix login` becomes `[WEB] Fix login`. If the field is missing, the plugin uses the full project name again.

### `icon`

A relative path to an SVG inside the project folder, up to 240 characters. The path must end in `.svg` and must not contain `\`, `:`, `..`, or empty segments. If the path is invalid or the file is missing, the plugin looks for `.idea/icon.svg`, then `icon.svg`.

### File limits

The plugin reads the whole file, up to 4 KiB. Extra keys are ignored. Broken JSON or values that fail validation are not applied: the previous short name stays in place so the prefix does not reset in the middle of an edit.

Updates usually appear within a minute.
