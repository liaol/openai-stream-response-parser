class OpenAIStreamParser {
    constructor() {
        this.initializeElements();
        this.bindEvents();
        this.parsedData = null;
    }

    initializeElements() {
        this.streamInput = document.getElementById('streamInput');
        this.parseBtn = document.getElementById('parseBtn');
        this.clearBtn = document.getElementById('clearBtn');
        this.exampleBtn = document.getElementById('exampleBtn');
        this.parsedJson = document.getElementById('parsedJson');
        this.errorSection = document.getElementById('errorSection');
        this.errorMessage = document.getElementById('errorMessage');
        this.copyJsonBtn = document.getElementById('copyJsonBtn');
    }

    bindEvents() {
        this.parseBtn.addEventListener('click', () => this.parseStream());
        this.clearBtn.addEventListener('click', () => this.clearAll());
        this.exampleBtn.addEventListener('click', () => this.loadExample());
        this.copyJsonBtn.addEventListener('click', () => this.copyToClipboard('json'));

        // Support keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.parseStream();
                }
            }
        });
    }

    parseStream() {
        const input = this.streamInput.value.trim();
        if (!input) {
            this.showError('Please input streaming response data');
            return;
        }

        try {
            this.hideError();
            const result = this.processStreamData(input);
            this.displayResults(result);
            this.showSuccessMessage('Parse successful!');
        } catch (error) {
            this.showError(`Parse failed: ${error.message}`);
        }
    }

    processStreamData(input) {
        // Handle continuous data: lines (without newline separators)
        let processedInput = input;
        if (!input.includes('\n') && input.includes('data: ')) {
            // Replace continuous data: with newline separation
            processedInput = input.replace(/data: /g, '\ndata: ').trim();
        }

        const lines = processedInput.split('\n').filter(line => line.trim());
        const chunks = [];
        let fullContent = '';
        let metadata = null;
        let totalTokens = 0;
        let completionTokens = 0;
        let promptTokens = 0;
        let finishReason = null;

        for (const line of lines) {
            if (line.startsWith('data: ')) {
                const dataStr = line.substring(6).trim();
                
                if (dataStr === '[DONE]') {
                    break;
                }

                try {
                    const chunk = JSON.parse(dataStr);
                    chunks.push(chunk);

                    // Save metadata (from first chunk)
                    if (!metadata && chunk.id) {
                        metadata = {
                            id: chunk.id,
                            object: chunk.object,
                            created: chunk.created,
                            model: chunk.model
                        };
                    }

                    // Concatenate content
                    if (chunk.choices && chunk.choices[0] && chunk.choices[0].delta) {
                        const delta = chunk.choices[0].delta;
                        if (delta.content) {
                            fullContent += delta.content;
                        }
                    }

                    // Get finish_reason
                    if (chunk.choices && chunk.choices[0] && chunk.choices[0].finish_reason) {
                        finishReason = chunk.choices[0].finish_reason;
                    }

                    // Count token usage
                    if (chunk.usage) {
                        totalTokens = chunk.usage.total_tokens || 0;
                        completionTokens = chunk.usage.completion_tokens || 0;
                        promptTokens = chunk.usage.prompt_tokens || 0;
                    }

                } catch (e) {
                    console.warn('Skipping invalid JSON line:', dataStr);
                }
            }
        }

        // Build complete response object
        const completeResponse = {
            id: metadata?.id || 'chatcmpl-unknown',
            object: 'chat.completion',
            created: metadata?.created || Math.floor(Date.now() / 1000),
            model: metadata?.model || 'unknown',
            choices: [{
                index: 0,
                message: {
                    role: 'assistant',
                    content: fullContent
                },
                finish_reason: finishReason || 'stop'
            }],
            usage: {
                prompt_tokens: promptTokens,
                completion_tokens: completionTokens,
                total_tokens: totalTokens
            }
        };

        return {
            content: fullContent,
            completeResponse,
            chunks,
            stats: {
                totalChunks: chunks.length,
                contentLength: fullContent.length,
                totalTokens,
                completionTokens,
                promptTokens,
                model: metadata?.model || 'unknown'
            }
        };
    }

    displayResults(result) {
        this.parsedData = result;

        // Display complete JSON
        this.parsedJson.textContent = JSON.stringify(result.completeResponse, null, 2);
    }

    

    async copyToClipboard(type) {
        if (!this.parsedData) {
            this.showError('No content to copy');
            return;
        }

        const textToCopy = JSON.stringify(this.parsedData.completeResponse, null, 2);

        try {
            await navigator.clipboard.writeText(textToCopy);
            this.showSuccessMessage('Copied to clipboard!');
        } catch (err) {
            // Fallback method
            const textArea = document.createElement('textarea');
            textArea.value = textToCopy;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            this.showSuccessMessage('Copied to clipboard!');
        }
    }

    clearAll() {
        this.streamInput.value = '';
        this.parsedJson.textContent = '';
        this.parsedData = null;
        this.hideError();
    }

    loadExample() {
        const exampleData = `data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":"assistant","content":"","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"{\"","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"name","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"\": \"","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"Beijing","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"\", \"","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"population\":","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":" ","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"217100","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":"00}","reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":null,"reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":"stop","matched_stop":1}],"usage":null}data: {"id":"0f4b1e88156f40dfaa332e8398d42f4c","object":"chat.completion.chunk","created":1760413082,"model":"qwen3","choices":[{"index":0,"delta":{"role":null,"content":null,"reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":"stop","matched_stop":1}],"usage":null}data: [DONE]`;

        this.streamInput.value = exampleData;
        this.showSuccessMessage('Example data loaded!');
    }

    showError(message) {
        this.errorMessage.textContent = message;
        this.errorSection.style.display = 'block';
    }

    hideError() {
        this.errorSection.style.display = 'none';
    }

    showSuccessMessage(message) {
        // Create success message element
        const successDiv = document.createElement('div');
        successDiv.className = 'success-message';
        successDiv.textContent = message;
        successDiv.style.display = 'block';
        
        // Insert at the top of input section
        const inputSection = document.querySelector('.input-section');
        inputSection.insertBefore(successDiv, inputSection.firstChild);
        
        // Auto hide after 3 seconds
        setTimeout(() => {
            successDiv.remove();
        }, 3000);
    }
}

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    new OpenAIStreamParser();
});