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
        let fullReasoningContent = '';
        let metadata = null;
        let totalTokens = 0;
        let completionTokens = 0;
        let promptTokens = 0;
        let reasoningTokens = 0;
        let finishReason = null;
        let matchedStop = null;
        let logprobs = null;
        let toolCalls = [];
        let promptTokensDetails = null;
        let completionTokensDetails = null;
        let responseMetadata = null;

        for (const line of lines) {
            if (line.startsWith('data: ')) {
                const dataStr = line.substring(6).trim();
                
                if (dataStr === '') {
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

                    // Extract metadata if present
                    if (chunk.metadata) {
                        responseMetadata = chunk.metadata;
                    }

                    // Process choices
                    if (chunk.choices && chunk.choices[0]) {
                        const choice = chunk.choices[0];
                        
                        // Handle delta content
                        if (choice.delta) {
                            const delta = choice.delta;
                            
                            // Concatenate regular content
                            if (delta.content) {
                                fullContent += delta.content;
                            }
                            
                            // Concatenate reasoning content
                            if (delta.reasoning_content) {
                                fullReasoningContent += delta.reasoning_content;
                            }
                            
                            // Handle tool calls
                            if (delta.tool_calls) {
                                delta.tool_calls.forEach(toolCall => {
                                    // Find existing tool call or create new one
                                    let existingToolCall = toolCalls.find(tc => tc.id === toolCall.id);
                                    if (!existingToolCall) {
                                        existingToolCall = {
                                            id: toolCall.id,
                                            index: toolCall.index,
                                            type: toolCall.type,
                                            function: {
                                                name: toolCall.function?.name || '',
                                                arguments: ''
                                            }
                                        };
                                        toolCalls.push(existingToolCall);
                                    }
                                    
                                    // Append function arguments
                                    if (toolCall.function?.arguments) {
                                        existingToolCall.function.arguments += toolCall.function.arguments;
                                    }
                                });
                            }
                        }

                        // Handle message (for non-streaming format)
                        if (choice.message) {
                            const message = choice.message;
                            if (message.content) {
                                fullContent = message.content;
                            }
                            if (message.reasoning_content) {
                                fullReasoningContent = message.reasoning_content;
                            }
                            if (message.tool_calls) {
                                toolCalls = message.tool_calls;
                            }
                        }

                        // Get finish_reason and matched_stop
                        if (choice.finish_reason) {
                            finishReason = choice.finish_reason;
                        }
                        if (choice.matched_stop !== undefined) {
                            matchedStop = choice.matched_stop;
                        }
                        
                        // Get logprobs
                        if (choice.logprobs) {
                            logprobs = choice.logprobs;
                        }
                    }

                    // Count token usage
                    if (chunk.usage) {
                        totalTokens = chunk.usage.total_tokens || 0;
                        completionTokens = chunk.usage.completion_tokens || 0;
                        promptTokens = chunk.usage.prompt_tokens || 0;
                        reasoningTokens = chunk.usage.reasoning_tokens || 0;
                        
                        // Handle detailed token information
                        if (chunk.usage.prompt_tokens_details) {
                            promptTokensDetails = chunk.usage.prompt_tokens_details;
                        }
                        if (chunk.usage.completion_tokens_details) {
                            completionTokensDetails = chunk.usage.completion_tokens_details;
                        }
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
                    content: fullContent,
                    ...(fullReasoningContent && { reasoning_content: fullReasoningContent }),
                    ...(toolCalls.length > 0 && { tool_calls: toolCalls })
                },
                logprobs: logprobs,
                finish_reason: finishReason || 'stop',
                ...(matchedStop !== null && { matched_stop: matchedStop })
            }],
            usage: {
                prompt_tokens: promptTokens,
                total_tokens: totalTokens,
                completion_tokens: completionTokens,
                ...(promptTokensDetails && { prompt_tokens_details: promptTokensDetails }),
                ...(completionTokensDetails && { completion_tokens_details: completionTokensDetails }),
                ...(reasoningTokens > 0 && { reasoning_tokens: reasoningTokens })
            },
            ...(responseMetadata && { metadata: responseMetadata })
        };

        return {
            content: fullContent,
            reasoningContent: fullReasoningContent,
            toolCalls: toolCalls,
            completeResponse,
            chunks,
            stats: {
                totalChunks: chunks.length,
                contentLength: fullContent.length,
                reasoningContentLength: fullReasoningContent.length,
                toolCallsCount: toolCalls.length,
                totalTokens,
                completionTokens,
                promptTokens,
                reasoningTokens,
                model: metadata?.model || 'unknown',
                finishReason: finishReason,
                matchedStop: matchedStop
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
        const exampleData = `data: {"id":"f84a595f61444ac0916dc8691ed2a855","object":"chat.completion.chunk","created":1760668854,"model":"deepseek-v3","choices":[{"index":0,"delta":{"role":"assistant","content":"","reasoning_content":"我们有两个问题：","tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}
data: {"id":"f84a595f61444ac0916dc8691ed2a855","object":"chat.completion.chunk","created":1760668854,"model":"deepseek-v3","choices":[{"index":0,"delta":{"role":null,"content":"我需要查询","reasoning_content":"1. 用户想知道北京的天气情况","tool_calls":null},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}
data: {"id":"f84a595f61444ac0916dc8691ed2a855","object":"chat.completion.chunk","created":1760668854,"model":"deepseek-v3","choices":[{"index":0,"delta":{"role":null,"content":null,"reasoning_content":"2. 用户想知道当前时间","tool_calls":[{"id":"call_1db561a84dfb45a4ac592286","index":-1,"type":"function","function":{"name":"get_current_weather","arguments":"{\"location\": \"北京市\"}"}}]},"logprobs":null,"finish_reason":null,"matched_stop":null}],"usage":null}
data: {"id":"f84a595f61444ac0916dc8691ed2a855","object":"chat.completion.chunk","created":1760668854,"model":"deepseek-v3","choices":[{"index":0,"delta":{"role":null,"content":null,"reasoning_content":"我需要调用相应的工具来获取这些信息。","tool_calls":[{"id":"call_75a34cfd68754fa4ab0f229d","index":-1,"type":"function","function":{"name":"get_current_time","arguments":"{}"}}]},"logprobs":null,"finish_reason":"tool_calls","matched_stop":null}],"usage":null}
data: {"id":"f84a595f61444ac0916dc8691ed2a855","object":"chat.completion.chunk","created":1760668854,"model":"deepseek-v3","choices":[{"index":0,"delta":{"role":null,"content":null,"reasoning_content":null,"tool_calls":null},"logprobs":null,"finish_reason":"tool_calls","matched_stop":null}],"usage":{"prompt_tokens":239,"total_tokens":1419,"completion_tokens":1180,"prompt_tokens_details":null,"completion_tokens_details":{"reasoning_tokens":1092},"reasoning_tokens":0},"metadata":{"weight_version":"default"}}
data: [DONE]`;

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