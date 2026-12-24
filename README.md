# Guardara API reference

The [OpenAPI 3.1 description](openapi.yaml) of the Guardara AI API, and the site at
[api.guardara.ai](https://api.guardara.ai) that is built from it.

The API itself is at `https://www.guardara.ai/api/v1`. To start using it, see the
[quickstart](https://developer.guardara.ai/quickstart/).

## Use the description

Import `openapi.yaml` into Postman or a code generator:

```sh
curl -O https://api.guardara.ai/openapi.yaml
```

There are ready-made SDKs for [Python](https://github.com/guardara/guardara-python),
[JavaScript and TypeScript](https://github.com/guardara/guardara-js) and
[Go](https://github.com/guardara/guardara-go).

## Work on the site

You need Node.js 22 or newer.

```sh
npm install
npm test
npm run dev    # http://localhost:8080
```

| File | What it holds |
| --- | --- |
| `openapi.yaml` | Every endpoint, parameter, field and example. The endpoint pages come from here |
| `samples.mjs` | The code samples |
| `overview.md` | The front page |
| `tools/types.mjs` | Prints the record types for the SDKs |
| `site.mjs`, `theme/` | The page shell and its styles. [guardara/developer](https://github.com/guardara/developer) has the same copy: change both |

A push to `main` publishes the site.

## License

[MIT](LICENSE)
