import { checkSemanticDuplicate } from '@/lib/blogAiService';

const mockCreate = jest.fn();

jest.mock('openai', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: mockCreate } },
  })),
}));

const existing = [
  { blogId: 'b-1', blogTitle: 'Intro to Robotics', shortDescription: 'Robotics basics' },
];

function nvidiaResponse(content: string, finishReason: string = 'stop') {
  return { choices: [{ finish_reason: finishReason, message: { content } }] };
}

function transientError(status?: number, message?: string) {
  const err: any = new Error(message || `NVIDIA HTTP ${status || 503}`);
  if (status) err.status = status;
  return err;
}

describe('Blog AI duplicate comparison (NVIDIA + NeMoGuard fallback)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NVIDIA_API_KEY = 'nvapi-VALIDTESTKEY';
    delete process.env.NVIDIA_DUPLICATE_MODEL;
    delete process.env.NVIDIA_DUPLICATE_FALLBACK_MODEL;
    delete process.env.BLOG_AI_NVIDIA_TIMEOUT_MS;
    delete process.env.BLOG_AI_NVIDIA_FALLBACK_TIMEOUT_MS;
  });

  afterEach(() => {
    delete process.env.NVIDIA_API_KEY;
    delete process.env.NVIDIA_DUPLICATE_MODEL;
    delete process.env.NVIDIA_DUPLICATE_FALLBACK_MODEL;
    delete process.env.BLOG_AI_NVIDIA_TIMEOUT_MS;
    delete process.env.BLOG_AI_NVIDIA_FALLBACK_TIMEOUT_MS;
    jest.restoreAllMocks();
  });

  it('reports a duplicate for an existing published blog submitted again', async () => {
    mockCreate.mockResolvedValue(
      nvidiaResponse(
        JSON.stringify({
          isDuplicate: true,
          matchBlogId: 'b-1',
          matchTitle: 'Intro to Robotics',
          reason: 'Same topic',
        })
      )
    );

    const result = await checkSemanticDuplicate(
      { title: 'Intro to Robotics', shortDescription: 'Robotics basics' },
      existing
    );
    expect(result.ok).toBe(true);
    expect(result.provider).toBe('nvidia');
    expect(result.isDuplicate).toBe(true);
    expect(result.matchBlogId).toBe('b-1');
    expect(result.matchTitle).toBe('Intro to Robotics');
  });

  it('sends only supported parameters to the primary Nemotron model (no extra_body)', async () => {
    mockCreate.mockResolvedValue(nvidiaResponse('{"isDuplicate": false}'));

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(result.ok).toBe(true);
    expect(result.isDuplicate).toBe(false);
    expect(result.matchBlogId).toBeNull();

    const OpenAI = require('openai').default;
    expect(OpenAI).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: 'https://integrate.api.nvidia.com/v1',
        apiKey: 'nvapi-VALIDTESTKEY',
        timeout: 15000,
        maxRetries: 0,
      })
    );
    const args = mockCreate.mock.calls[0][0];
    expect(args.model).toBe('nvidia/nemotron-3.5-lightning-30b-a3b');
    expect(args.response_format).toEqual({ type: 'json_object' });
    expect(args).not.toHaveProperty('extra_body');
    expect(args).not.toHaveProperty('chat_template_kwargs');
    expect(args).not.toHaveProperty('reasoning_budget');
    expect(Object.keys(args).sort()).toEqual(
      ['max_tokens', 'messages', 'model', 'response_format', 'temperature'].sort()
    );
    expect(args.messages[1].content).not.toContain('reason');
  });

  it('detects same topic with a different title from Nemotron', async () => {
    mockCreate.mockResolvedValue(
      nvidiaResponse(
        JSON.stringify({
          isDuplicate: true,
          matchBlogId: 'b-1',
          matchTitle: 'Intro to Robot',
          confidence: 0.92,
        })
      )
    );

    const result = await checkSemanticDuplicate(
      { title: 'A Beginner Guide to Robotic Systems', shortDescription: 'Basics of robotics' },
      existing
    );
    expect(result.ok).toBe(true);
    expect(result.provider).toBe('nvidia');
    expect(result.isDuplicate).toBe(true);
    expect(result.matchBlogId).toBe('b-1');
    expect(result.matchTitle).toBe('Intro to Robotics');
  });

  it('accepts a completely new topic with minimal duplicate JSON', async () => {
    mockCreate.mockResolvedValue(nvidiaResponse('{"isDuplicate": false}'));

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits and superposition' },
      existing
    );
    expect(result.ok).toBe(true);
    expect(result.isDuplicate).toBe(false);
  });

  it('accepts valid JSON with markdown fences and surrounding text', async () => {
    mockCreate.mockResolvedValue(
      nvidiaResponse(
        'Here is the result:\n```json\n{"isDuplicate": true, "matchBlogId": "b-1", "matchTitle": "Intro to Robotics"}\n```\nDone.'
      )
    );

    const result = await checkSemanticDuplicate(
      { title: 'Intro to Robotics', shortDescription: 'Robotics basics' },
      existing
    );
    expect(result.ok).toBe(true);
    expect(result.isDuplicate).toBe(true);
    expect(result.matchBlogId).toBe('b-1');
  });

  it('treats finish_reason length as truncation even if the text looks complete', async () => {
    mockCreate.mockResolvedValue(nvidiaResponse('{"isDuplicate": false}', 'length'));

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.isDuplicate).toBeUndefined();
    expect(result.details?.some((d) => d.includes('truncated'))).toBe(true);
  });

  it('fails closed on malformed model responses from both NVIDIA models', async () => {
    mockCreate.mockResolvedValue(
      nvidiaResponse('{"isDuplicate": false, "matchBlogId": "x" "matchTitle": "oops"}')
    );

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.isDuplicate).toBeUndefined();
    expect(result.details?.every((d) => d.includes('malformed JSON'))).toBe(true);
  });

  it('fails closed on non-JSON and missing/non-boolean isDuplicate fields', async () => {
    mockCreate.mockResolvedValue(nvidiaResponse('I think these are different topics.'));

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.isDuplicate).toBeUndefined();

    mockCreate.mockResolvedValue(nvidiaResponse('{"matchBlogId": "b-1"}'));
    const invalid = await checkSemanticDuplicate(
      { title: 'Intro to Robotics', shortDescription: 'Robotics basics' },
      existing
    );
    expect(invalid.ok).toBe(false);
    expect(invalid.isDuplicate).toBeUndefined();
  });

  it('sends only supported parameters to NeMoGuard when Nemotron fails', async () => {
    mockCreate
      .mockRejectedValueOnce(transientError(503))
      .mockResolvedValueOnce(nvidiaResponse('off-topic '));

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(mockCreate).toHaveBeenCalledTimes(2);
    const fallbackArgs = mockCreate.mock.calls[1][0];
    expect(fallbackArgs.model).toBe('nvidia/llama-3.1-nemoguard-8b-topic-control');
    expect(Object.keys(fallbackArgs).sort()).toEqual(
      ['max_tokens', 'messages', 'model', 'temperature'].sort()
    );
    expect(fallbackArgs).not.toHaveProperty('extra_body');
    expect(fallbackArgs).not.toHaveProperty('response_format');
    expect(result.ok).toBe(false);
    expect(result.isDuplicate).toBeUndefined();
    expect(result.details?.some((d) => d.includes('topic-safety label'))).toBe(true);

    const OpenAI = require('openai').default;
    expect(OpenAI).toHaveBeenLastCalledWith(
      expect.objectContaining({
        baseURL: 'https://integrate.api.nvidia.com/v1',
        apiKey: 'nvapi-VALIDTESTKEY',
        timeout: 20000,
        maxRetries: 0,
      })
    );
  });

  it('never marks a blog duplicate-free when NeMoGuard returns either topic label', async () => {
    for (const label of ['on-topic', 'off-topic']) {
      mockCreate
        .mockRejectedValueOnce(transientError(503))
        .mockResolvedValueOnce(nvidiaResponse(label));

      const result = await checkSemanticDuplicate(
        { title: 'Quantum Computing', shortDescription: 'Qubits' },
        existing
      );
      expect(result.ok).toBe(false);
      expect(result.isDuplicate).toBeUndefined();
      expect(result.error).toContain('not been marked as duplicate-free');
    }
  });

  it('retries a transient API timeout on the fallback model then fails closed on its label', async () => {
    const timeoutError: any = new Error('Request timed out');
    timeoutError.code = 'ETIMEDOUT';
    mockCreate
      .mockRejectedValueOnce(transientError(503))
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce(nvidiaResponse('on-topic'));

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(mockCreate).toHaveBeenCalledTimes(3);
    expect(result.ok).toBe(false);
    expect(result.isDuplicate).toBeUndefined();
  });

  it('remains fail-closed when both NVIDIA models time out or fail', async () => {
    const timeoutError: any = new Error('Request timed out');
    timeoutError.code = 'ETIMEDOUT';
    mockCreate.mockRejectedValue(timeoutError);

    const result = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(result.ok).toBe(false);
    expect(result.isDuplicate).toBeUndefined();
    expect(result.error).toContain('not been marked as duplicate-free');
  });

  it('handles rate limits with cooldown and never issues a duplicate-free token from NeMoGuard', async () => {
    const rateLimitError = transientError(429, 'rate limit exceeded');
    mockCreate
      .mockRejectedValueOnce(rateLimitError)
      .mockResolvedValueOnce(nvidiaResponse('off-topic'))
      .mockResolvedValueOnce(nvidiaResponse('on-topic'));

    const first = await checkSemanticDuplicate(
      { title: 'Intro to Robotics', shortDescription: 'Robotics basics' },
      existing
    );
    expect(first.ok).toBe(false);
    expect(first.isDuplicate).toBeUndefined();
    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate.mock.calls[0][0].model).toBe('nvidia/nemotron-3.5-lightning-30b-a3b');
    expect(mockCreate.mock.calls[1][0].model).toBe('nvidia/llama-3.1-nemoguard-8b-topic-control');

    const second = await checkSemanticDuplicate(
      { title: 'Quantum Computing', shortDescription: 'Qubits' },
      existing
    );
    expect(second.ok).toBe(false);
    expect(second.isDuplicate).toBeUndefined();
    expect(mockCreate).toHaveBeenCalledTimes(3);
    expect(mockCreate.mock.calls[2][0].model).toBe('nvidia/llama-3.1-nemoguard-8b-topic-control');
  });
});
