# OpenAI Stream Response Parser

A simple frontend tool to parse and merge OpenAI streaming responses into complete JSON responses.

## Features

- Parse OpenAI Server-Sent Events (SSE) format responses
- Support both newline-separated and continuous formats
- Generate standard OpenAI Chat Completion response format
- One-click copy to clipboard
- Modern responsive UI

## Usage

1. Paste OpenAI streaming response data into the input box
2. Click "Parse Response" or press Ctrl/Cmd + Enter
3. View the complete JSON response
4. Copy the result to clipboard

## Supported Format

```
data: {"id":"chatcmpl-123","object":"chat.completion.chunk",...}
data: {"id":"chatcmpl-123","object":"chat.completion.chunk",...}
data: [DONE]
```

## Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Or simply open `index.html` in your browser.

## GitHub Pages Deployment

1. Push code to GitHub repository
2. Go to repository Settings > Pages
3. Select "Deploy from a branch"
4. Choose "main" branch and "/ (root)" folder
5. Save and wait for deployment

## Tech Stack

- Pure HTML/CSS/JavaScript
- No external dependencies
- Responsive design

## License

MIT