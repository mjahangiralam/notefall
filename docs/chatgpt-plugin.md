# NoteFall Studio MCP

Endpoint: `https://notefall.aieconlab.org/api/mcp` (Streamable HTTP, anonymous, stateless).

The tools generate bounded original MIDI preview links, analyze supplied notes and describe public capabilities. They do not access private local projects or render media remotely. Preview data lives in the URL fragment, so it is not sent with the browser HTTP request. Opening a preview uses the normal dirty-project confirmation. No uploaded audio or credentials are required. The website's public access is separate from private ChatGPT plugin installation.
