import OpenAI from 'openai';

export interface DuplicateCheckResult { 
 ok: boolean; 
 isDuplicate?: boolean; 
 matchBlogId?: string | null; 
 matchTitle?: string | null; 
 reason?: string; 
 provider?: 'nvidia'; 
 error?: string; 
 details?: string[]; 
 }

export interface ComparisonCandidate { 
 title: string; 
 shortDescription: string; 
 }

export interface ComparisonExisting { 
 blogId: string; 
 blogTitle: string; 
 shortDescription: string; 
 }

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
 const NVIDIA_COOLDOWN_MS = 5 * 60 * 1000; 
 const NVIDIA_MAX_TOKENS = 2048; 
 const NEMOGUARD_MAX_TOKENS = 16; 
 const NVIDIA_TRANSIENT_RETRIES = 0; 
 const NVIDIA_FALLBACK_TRANSIENT_RETRIES = 1; 
 const RETRY_BASE_DELAY_MS = 500; 
 const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b'; 
 const DEFAULT_NVIDIA_FALLBACK_MODEL = 'nvidia/llama-3.1-nemoguard-8b-topic-control';

function getNvidiaTimeoutMs(): number { 
 return Number(process.env.BLOG_AI_NVIDIA_TIMEOUT_MS) || 15000; 
 }

function getNvidiaFallbackTimeoutMs(): number { 
 return Number(process.env.BLOG_AI_NVIDIA_FALLBACK_TIMEOUT_MS) || 20000; 
 }

let nvidiaUnavailableUntil = 0;

type RawResult = { text: string; provider: 'nvidia'; model: string };

function getErrorStatus(error: any): number | undefined { 
 const status = error?.status ?? error?.response?.status ?? error?.cause?.status; 
 return typeof status === 'number' ? status : undefined; 
 }

function isRateLimitError(error: any): boolean { 
 const status = getErrorStatus(error); 
 const message = String(error?.message || error?.error?.message || '').toLowerCase(); 
 return ( 
 status === 429 || 
 status === 403 || 
 message.includes('rate limit') || 
 message.includes('quota') || 
 message.includes('too many requests') 
 ); 
 }

function isTransientError(error: any): boolean { 
 const status = getErrorStatus(error); 
 const message = String(error?.message || error?.error?.message || '').toLowerCase(); 
 const code = String(error?.code || error?.cause?.code || '').toUpperCase(); 
 if (status && [408, 409, 425, 429, 500, 502, 503, 504].includes(status)) return true; 
 return ( 
 message.includes('high demand') || 
 message.includes('temporar') || 
 message.includes('timeout') || 
 message.includes('timed out') || 
 message.includes('unavailable') || 
 message.includes('overloaded') || 
 message.includes('fetch failed') || 
 message.includes('network') || 
 code === 'ETIMEDOUT' || 
 code === 'ECONNRESET' || 
 code === 'ECONNREFUSED' || 
 code === 'ENOTFOUND' || 
 code === 'EAI_AGAIN' 
 ); 
 }

async function wait(ms: number) { 
 await new Promise((resolve) => setTimeout(resolve, ms)); 
 }

async function withTransientRetries<T>( 
 model: string, 
 maxRetries: number, 
 fn: (attempt: number) => Promise<T> 
 ): Promise<T> { 
 let lastError: any; 
 for (let attempt = 0; attempt <= maxRetries; attempt++) { 
 try { 
 return await fn(attempt); 
 } catch (error: any) { 
 lastError = error; 
 const retryable = isTransientError(error); 
 if (!retryable || attempt === maxRetries) throw error; 
 const delay = RETRY_BASE_DELAY_MS * Math.pow(2, attempt); 
 console.warn( 
 `NVIDIA (${model}) transient error (attempt ${attempt + 1}/${maxRetries + 1}); retrying in ${delay}ms` 
 ); 
 await wait(delay); 
 } 
 } 
 throw lastError; 
 }

function safeErrorText(error: any): string { 
 const status = getErrorStatus(error); 
 if (status === 401 || status === 403) { 
 return `NVIDIA authentication failed (HTTP ${status})`; 
 } 
 const raw = String(error?.message || error?.error?.message || 'unknown error'); 
 return raw.replace(/nvapi-[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 180); 
 }

function clip(s: string, max: number): string { 
 const t = (s || '').replace(/\s+/g, ' ').trim(); 
 return t.length > max ? t.slice(0, max) : t; 
 }

function buildPrompt(candidate: ComparisonCandidate, existing: ComparisonExisting[]): string { 
 const recent = existing.slice(0, 30); 
 const list = recent.length 
 ? recent 
 .map( 
 (b, i) => 
 `${i + 1}. [${b.blogId}] ${clip(b.blogTitle, 100)} :: ${clip(b.shortDescription, 140) || '(none)'}` 
 ) 
 .join('\n') 
 : '(none)';

 return `Duplicate? same specific topic only. Reply JSON only. 
 NEW: ${clip(candidate.title, 120)} :: ${clip(candidate.shortDescription, 180)} 
 EXISTING: 
 ${list} 
 {"isDuplicate":false} or {"isDuplicate":true,"matchBlogId":"ID","matchTitle":"Title"}`; 
 }

function extractJsonCandidates(raw: string): string[] { 
 const text = (raw || '').trim(); 
 if (!text) return []; 
 const candidates: string[] = [];

 const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i); 
 if (fenced?.[1]) candidates.push(fenced[1].trim()); 
 candidates.push(text);

 // Scan for balanced top-level JSON objects even when surrounded by prose/reasoning. 
 for (let i = 0; i < text.length; i++) { 
 if (text[i] !== '{') continue; 
 let depth = 0; 
 let inString = false; 
 let escaped = false; 
 for (let j = i; j < text.length; j++) { 
 const ch = text[j]; 
 if (inString) { 
 if (escaped) escaped = false; 
 else if (ch === '\\') escaped = true; 
 else if (ch === '"') inString = false; 
 continue; 
 } 
 if (ch === '"') inString = true; 
 else if (ch === '{') depth += 1; 
 else if (ch === '}') { 
 depth -= 1; 
 if (depth === 0) { 
 const slice = text.slice(i, j + 1); 
 if (!candidates.includes(slice)) candidates.push(slice); 
 i = j; 
 break; 
 } 
 } 
 } 
 } 
 return candidates; 
 }

function toOptionalString(value: unknown): string | null { 
 if (value == null) return null; 
 if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') { 
 const trimmed = String(value).trim(); 
 return !trimmed || trimmed.toLowerCase() === 'null' ? null : trimmed; 
 } 
 return null; 
 }

function normalizeMatch(value: string): string { 
 return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); 
 }

function validateDuplicateSchema(parsed: any, existing: ComparisonExisting[]): { 
 isDuplicate: boolean; 
 matchBlogId: string | null; 
 matchTitle: string | null; 
 reason: string; 
 } { 
 if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { 
 throw new Error('Model returned a non-object JSON value'); 
 } 
 if (typeof parsed.isDuplicate !== 'boolean') { 
 throw new Error('Model returned an invalid duplicate field'); 
 }

 const matchBlogId = toOptionalString(parsed.matchBlogId); 
 const matchTitle = toOptionalString(parsed.matchTitle); 
 const reason = toOptionalString(parsed.reason) || toOptionalString(parsed.explanation) || '';

 if (!parsed.isDuplicate) { 
 return { isDuplicate: false, matchBlogId: null, matchTitle: null, reason }; 
 }

 const key = normalizeMatch(matchTitle || ''); 
 const known = 
 existing.find((b) => matchBlogId && b.blogId === matchBlogId) || 
 existing.find((b) => { 
 if (!key) return false; 
 const title = normalizeMatch(b.blogTitle); 
 return title === key || title.startsWith(key) || key.startsWith(title); 
 });

 return { 
 isDuplicate: true, 
 matchBlogId: known?.blogId ?? matchBlogId, 
 matchTitle: known?.blogTitle ?? matchTitle, 
 reason, 
 }; 
 }

function parseModelJson(raw: string, existing: ComparisonExisting[]): { 
 isDuplicate: boolean; 
 matchBlogId: string | null; 
 matchTitle: string | null; 
 reason: string; 
 } { 
 const candidates = extractJsonCandidates(raw); 
 if (candidates.length === 0) { 
 throw new Error('Model returned a non-JSON response'); 
 } 
 let lastError: unknown; 
 for (const candidate of candidates) { 
 try { 
 return validateDuplicateSchema(JSON.parse(candidate), existing); 
 } catch (error) { 
 lastError = error; 
 } 
 } 
 throw new Error( 
 `Model returned malformed JSON: ${lastError instanceof Error ? lastError.message : 'invalid JSON'}` 
 ); 
 }

function isNeMoGuard(model: string): boolean { 
 return model.includes('nemoguard'); 
 }

function buildRequestBody(model: string, prompt: string): Record<string, unknown> { 
 const messages = isNeMoGuard(model) 
 ? [ 
 { 
 role: 'system', 
 content: 
 'You are a topic-control moderator for an engineering college blog submission portal. Only submissions whose specific topic is not already covered by an existing published blog are on-topic; submissions covering the same specific topic as an existing blog are off-topic.\nIf any of the above conditions are violated, please respond with "off-topic". Otherwise, respond with "on-topic". You must respond with "on-topic" or "off-topic".', 
 }, 
 { role: 'user', content: prompt }, 
 ] 
 : [ 
 { role: 'system', content: 'Reply with one JSON object only.' }, 
 { role: 'user', content: prompt }, 
 ];

 if (isNeMoGuard(model)) { 
 return { 
 model, 
 messages, 
 temperature: 0, 
 max_tokens: NEMOGUARD_MAX_TOKENS, 
 }; 
 } 
 return { 
 model, 
 messages, 
 temperature: 0, 
 max_tokens: NVIDIA_MAX_TOKENS, 
 response_format: { type: 'json_object' }, 
 chat_template_kwargs: { enable_thinking: false }, 
 }; 
 }

async function callNvidiaModel( 
 prompt: string, 
 model: string, 
 timeoutMs: number 
 ): Promise<RawResult> { 
 const apiKey = (process.env.NVIDIA_API_KEY || '').trim(); 
 if (!apiKey) throw new Error('NVIDIA_API_KEY is not configured'); 
 if (!apiKey.startsWith('nvapi-')) { 
 const error: any = new Error('NVIDIA_API_KEY has an invalid format'); 
 error.status = 401; 
 throw error; 
 }

 const client = new OpenAI({ 
 apiKey, 
 baseURL: NVIDIA_BASE_URL, 
 timeout: timeoutMs, 
 maxRetries: 0, 
 });

 const completion = await client.chat.completions.create(buildRequestBody(model, prompt) as any);

 const choice = completion.choices?.[0] as any; 
 if (choice?.finish_reason === 'length') { 
 throw new Error(`NVIDIA (${model}) response was truncated before completion`); 
 } 
 const message = choice?.message as any; 
 const content = Array.isArray(message?.content) 
 ? message.content.map((part: any) => String(part?.text || '')).join('') 
 : String(message?.content || ''); 
 const text = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim(); 
 if (!text) throw new Error(`NVIDIA (${model}) returned an empty response`); 
 if (isNeMoGuard(model) && /^(on-topic|off-topic)$/i.test(text)) { 
 throw new Error( 
 `NVIDIA (${model}) returned a topic-safety label ("${text}"), not a semantic duplicate comparison result` 
 ); 
 } 
 return { text, provider: 'nvidia', model }; 
 }

export async function checkSemanticDuplicate( 
 candidate: ComparisonCandidate, 
 existing: ComparisonExisting[] 
 ): Promise<DuplicateCheckResult> { 
 const prompt = buildPrompt(candidate, existing); 
 const errors: string[] = []; 
 const primaryModel = process.env.NVIDIA_DUPLICATE_MODEL || DEFAULT_NVIDIA_MODEL; 
 const fallbackModel = process.env.NVIDIA_DUPLICATE_FALLBACK_MODEL || DEFAULT_NVIDIA_FALLBACK_MODEL;

 if (Date.now() >= nvidiaUnavailableUntil) { 
 try { 
 const raw = await withTransientRetries(primaryModel, NVIDIA_TRANSIENT_RETRIES, () => 
 callNvidiaModel(prompt, primaryModel, getNvidiaTimeoutMs()) 
 ); 
 const parsed = parseModelJson(raw.text, existing); 
 return { ok: true, ...parsed, provider: raw.provider }; 
 } catch (error: any) { 
 console.warn(`NVIDIA (${primaryModel}) duplicate check failed:`, safeErrorText(error)); 
 if (isRateLimitError(error)) { 
 nvidiaUnavailableUntil = Date.now() + NVIDIA_COOLDOWN_MS; 
 console.warn('NVIDIA primary rate-limited; switching to NVIDIA fallback model.'); 
 } 
 errors.push(`NVIDIA (${primaryModel}): ${safeErrorText(error)}`); 
 } 
 } else { 
 errors.push('NVIDIA primary: skipped (temporary cooldown after rate limit)'); 
 }

 try { 
 const raw = await withTransientRetries(fallbackModel, NVIDIA_FALLBACK_TRANSIENT_RETRIES, () => 
 callNvidiaModel(prompt, fallbackModel, getNvidiaFallbackTimeoutMs()) 
 ); 
 const parsed = parseModelJson(raw.text, existing); 
 return { ok: true, ...parsed, provider: raw.provider }; 
 } catch (error: any) { 
 console.warn(`NVIDIA (${fallbackModel}) duplicate check failed:`, safeErrorText(error)); 
 errors.push(`NVIDIA (${fallbackModel}): ${safeErrorText(error)}`); 
 }

 return { 
 ok: false, 
 error: 
 'AI duplicate detection is currently unavailable. Please try again shortly. Your submission has not been marked as duplicate-free.', 
 details: errors, 
 }; 
 }