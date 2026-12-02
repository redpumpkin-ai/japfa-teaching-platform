<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import Icon from './Icon.vue'
import { store } from '../store'
import { workspace, type PostmanItem } from '../runtime/workspace'
import { sendHttp, type HttpResult } from '../runtime/container'

// Postman-style variables. baseUrl points at the API inside the container.
const vars = reactive<Record<string, string>>({ itemId: '1' })
type Saved = { name: string; group?: string; method: string; url: string; body: string }

const urlOf = (u: { raw: string } | string) => (typeof u === 'string' ? u : u.raw)
const collection = computed<Saved[]>(() => {
  const out: Saved[] = []
  const walk = (items: PostmanItem[], group?: string) =>
    items.forEach((i) => {
      if (i.item) walk(i.item, i.name)
      else if (i.request)
        out.push({
          name: i.name,
          group,
          method: i.request.method,
          url: urlOf(i.request.url).replace('{{baseUrl}}', '/api'),
          body: i.request.body?.raw ?? '',
        })
    })
  walk(workspace.collection.item)
  return out
})

const method = ref('GET')
const url = ref('/api/items')
const body = ref('')
const sendToken = ref(true)
const reqTab = ref<'body' | 'headers'>('body')
const sending = ref(false)
const response = ref<(HttpResult & { requestLine: string }) | null>(null)
const active = ref('')
const history = ref<{ method: string; url: string; status?: number; ms: number }[]>([])

const hasBody = computed(() => ['POST', 'PATCH', 'PUT'].includes(method.value))
const resolve = (s: string) =>
  s
    .replace(/{{\$timestamp}}/g, String(Math.floor(Date.now() / 1000)))
    .replace(/{{(\w+)}}/g, (_, k: string) => (k === 'token' ? store.apiToken : (vars[k] ?? '')))

const headers = computed(() => {
  const h: Record<string, string> = {}
  if (hasBody.value) h['Content-Type'] = 'application/json'
  if (sendToken.value && store.apiToken) h.Authorization = `Bearer ${store.apiToken}`
  return h
})

function load(r: Saved) {
  active.value = r.name
  method.value = r.method
  url.value = r.url
  body.value = r.body
  reqTab.value = 'body'
}

const bodyError = computed(() => {
  if (!hasBody.value || !body.value.trim()) return ''
  try {
    JSON.parse(resolve(body.value))
    return ''
  } catch (e) {
    return 'Body bukan JSON yang valid'
  }
})

async function send() {
  if (sending.value || bodyError.value) return
  sending.value = true
  const path = resolve(url.value.trim()).replace(/^https?:\/\/localhost:3000/, '')
  const payload = hasBody.value && body.value.trim() ? resolve(body.value) : undefined
  const result = await sendHttp({ method: method.value, path, headers: headers.value, body: payload })
  response.value = { ...result, requestLine: `${method.value} ${path}` }
  history.value = [{ method: method.value, url: path, status: result.status, ms: result.ms }, ...history.value].slice(0, 8)
  // Same conveniences as the Postman collection scripts.
  try {
    const json = JSON.parse(result.body ?? '')
    if (path.endsWith('/auth/login') && json?.data?.token) store.apiToken = json.data.token
    if (method.value === 'POST' && path === '/api/items' && result.status === 201 && json?.data?.id)
      vars.itemId = String(json.data.id)
  } catch {
    /* non-JSON response */
  }
  sending.value = false
}

const pretty = computed(() => {
  const raw = response.value?.body ?? ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
})
const highlighted = computed(() =>
  pretty.value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(
      /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g,
      (m, str, colon, lit, num) =>
        str
          ? colon
            ? `<span class="k">${str}</span>${colon}`
            : `<span class="s">${str}</span>`
          : lit
            ? `<span class="l">${lit}</span>`
            : `<span class="n">${num}</span>`,
    ),
)
const tone = (s?: number) => (!s ? 'err' : s < 300 ? 'ok' : s < 500 ? 'warn' : 'err')
</script>

<template>
  <div class="api">
    <aside class="collection">
      <div class="col-head">
        <span>Collection</span>
        <span class="muted">StockFlow Items</span>
      </div>
      <div class="col-list">
        <template v-for="(r, i) in collection" :key="r.name">
          <div v-if="r.group && r.group !== collection[i - 1]?.group" class="col-group">{{ r.group }}</div>
          <button
            class="col-item"
            :class="{ active: active === r.name }"
            :title="`${r.method} ${r.url} · ${r.name}`"
            @click="load(r)"
          >
            <span class="m mono" :class="r.method.toLowerCase()">{{ r.method === 'DELETE' ? 'DEL' : r.method }}</span>
            <span class="nm">{{ r.name }}</span>
          </button>
        </template>
      </div>
      <div class="token" :class="{ on: store.apiToken }">
        <Icon name="key" :size="14" />
        <span v-if="store.apiToken">Token tersimpan</span>
        <span v-else>Belum login. Kirim <b>Login</b> dulu.</span>
        <button v-if="store.apiToken" class="icon-btn" aria-label="Hapus token" @click="store.apiToken = ''">
          <Icon name="close" :size="12" />
        </button>
      </div>
    </aside>

    <div class="main">
      <form class="reqline" @submit.prevent="send">
        <select v-model="method" class="mono method" :class="method.toLowerCase()" aria-label="HTTP method">
          <option v-for="m in ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']" :key="m">{{ m }}</option>
        </select>
        <div class="urlbox">
          <span class="mono base">localhost:3000</span>
          <input v-model="url" class="mono" spellcheck="false" aria-label="URL" />
        </div>
        <button class="btn btn-primary send" title="Send" aria-label="Send" :disabled="!store.boot.ready || sending || !!bodyError">
          <span v-if="sending" class="spinner" />
          <Icon v-else name="send" :size="14" /> <span class="send-label">Send</span>
        </button>
      </form>

      <div class="req-tabs">
        <button class="tab" :class="{ active: reqTab === 'body' }" @click="reqTab = 'body'">Body</button>
        <button class="tab" :class="{ active: reqTab === 'headers' }" @click="reqTab = 'headers'">
          Headers <span class="badge" style="background: var(--surface-3)">{{ Object.keys(headers).length }}</span>
        </button>
        <label class="auth" title="Kirim Bearer token">
          <input v-model="sendToken" type="checkbox" /> <Icon name="key" :size="13" class="auth-icon" />
          <span class="auth-label">Kirim Bearer token</span>
        </label>
      </div>
      <div class="req-body">
        <template v-if="reqTab === 'body'">
          <textarea
            v-if="hasBody"
            v-model="body"
            class="mono"
            spellcheck="false"
            placeholder='{ "sku": "...", "name": "..." }'
            aria-label="Request body (JSON)"
          />
          <p v-else class="muted pad">Request {{ method }} tidak memiliki body.</p>
          <p v-if="bodyError" class="body-error">{{ bodyError }}</p>
        </template>
        <table v-else class="hdrs mono">
          <tr v-for="(v, k) in headers" :key="k">
            <td>{{ k }}</td>
            <td>{{ k === 'Authorization' ? v.slice(0, 28) + '…' : v }}</td>
          </tr>
          <tr v-if="!Object.keys(headers).length"><td class="muted" colspan="2">Tidak ada header</td></tr>
        </table>
      </div>

      <div class="response">
        <div v-if="response" class="res-head">
          <span class="pane-title">Response</span>
          <span v-if="response.status" class="status mono" :class="tone(response.status)">
            {{ response.status }} {{ response.statusText }}
          </span>
          <span v-else class="status err">Gagal</span>
          <span class="muted mono">{{ response.ms }} ms</span>
          <span class="muted mono req">{{ response.requestLine }}</span>
        </div>
        <div v-if="response?.error" class="res-error">
          <strong>{{ response.error }}</strong>
          <p>API tidak menjawab. Pastikan server API berjalan (lihat Terminal → API). Server restart otomatis setiap kali Anda menyimpan file backend.</p>
        </div>
        <pre v-else-if="response" class="res-body" v-html="highlighted || '<span class=muted>(body kosong)</span>'" />
        <div v-else class="empty">
          <div>
            <Icon name="send" :size="22" />
            <p>Pilih request dari collection atau tulis sendiri, lalu klik <b>Send</b>.<br />Request dijalankan ke API Anda di <span class="mono">localhost:3000</span>.</p>
          </div>
        </div>
      </div>
      <div v-if="history.length" class="history">
        <span class="muted">Riwayat:</span>
        <button
          v-for="(h, i) in history"
          :key="i"
          class="hist mono"
          :title="`${h.method} ${h.url}`"
          @click="(method = h.method), (url = h.url)"
        >
          <span :class="['dot', tone(h.status)]" />{{ h.method }} {{ h.url }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.api {
  display: flex;
  height: 100%;
  min-height: 0;
  container: apitester / inline-size;
}
.req-tabs .tab,
.send {
  white-space: nowrap;
  flex: none;
}
.auth-icon {
  display: none;
}
/* Getting tight: smaller collection, icon-only Send and token toggle. */
@container apitester (max-width: 600px) {
  .api .collection {
    width: 160px;
  }
  .send-label,
  .auth-label {
    display: none;
  }
  .auth-icon {
    display: block;
  }
}
@container apitester (max-width: 470px) {
  .api .collection {
    width: 128px;
  }
  .api .col-item .m {
    width: 30px;
  }
  .api .method {
    padding: 0 2px;
  }
}
.collection {
  width: 200px;
  flex: none;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  background: var(--surface-2);
}
.col-head {
  padding: 10px 12px 6px;
  display: flex;
  flex-direction: column;
  font-weight: 600;
  font-size: 12.5px;
}
.muted {
  color: var(--text-3);
  font-weight: 400;
  font-size: 12px;
}
.col-list {
  flex: 1;
  overflow: auto;
  padding: 0 6px 6px;
}
.col-group {
  padding: 10px 6px 4px;
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-3);
}
.col-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border: 0;
  border-radius: 5px;
  background: none;
  text-align: left;
  font-size: 12px;
}
.col-item:hover {
  background: var(--surface-3);
}
.col-item.active {
  background: var(--surface);
  box-shadow: var(--shadow);
}
.m {
  width: 38px;
  flex: none;
  font-size: 10px;
  font-weight: 800;
}
.nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.get {
  color: var(--get);
}
.post {
  color: var(--post);
}
.patch,
.put {
  color: var(--patch);
}
.delete,
.del {
  color: var(--delete);
}
.token {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  font-size: 11.5px;
  background: var(--warn-soft);
  color: var(--warn);
}
.token.on {
  background: var(--pass-soft);
  color: var(--pass);
}
.token .icon-btn {
  width: 20px;
  height: 20px;
  margin-left: auto;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.reqline {
  display: flex;
  gap: 6px;
  padding: 10px;
}
.method {
  height: 34px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font-weight: 800;
  font-size: 12px;
  padding: 0 6px;
}
.urlbox {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 34px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 0 10px;
  font-size: 12.5px;
}
.base {
  color: var(--text-3);
}
.urlbox input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  font-size: 12.5px;
  background: none;
}
.send {
  height: 34px;
}
.req-tabs {
  display: flex;
  align-items: stretch;
  height: 34px;
  padding: 0 6px;
  border-bottom: 1px solid var(--border);
}
.auth {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
}
.req-body {
  height: 120px;
  flex: none;
  border-bottom: 1px solid var(--border);
  position: relative;
}
.req-body textarea {
  width: 100%;
  height: 100%;
  border: 0;
  resize: none;
  padding: 10px 12px;
  font-size: 12.5px;
  outline: none;
  background: var(--surface-2);
}
.pad {
  padding: 10px 12px;
  margin: 0;
}
.body-error {
  position: absolute;
  right: 8px;
  bottom: 6px;
  margin: 0;
  font-size: 11.5px;
  color: var(--fail);
}
.hdrs {
  font-size: 12px;
  margin: 8px 12px;
  border-collapse: collapse;
}
.hdrs td {
  padding: 3px 12px 3px 0;
}
.response {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.res-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
}
.req {
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.status {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 5px;
}
.status.ok {
  background: var(--pass-soft);
  color: var(--pass);
}
.status.warn {
  background: var(--warn-soft);
  color: var(--warn);
}
.status.err {
  background: var(--fail-soft);
  color: var(--fail);
}
.res-body {
  flex: 1;
  margin: 0;
  overflow: auto;
  padding: 10px 12px;
  font-size: 12.5px;
  line-height: 1.55;
}
.res-body :deep(.k) {
  color: var(--json-key);
}
.res-body :deep(.s) {
  color: var(--json-str);
}
.res-body :deep(.n) {
  color: var(--json-num);
}
.res-body :deep(.l) {
  color: var(--json-lit);
}
.res-error {
  padding: 14px;
  color: var(--fail);
  font-size: 13px;
}
.res-error p {
  color: var(--text-2);
}
.history {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 10px;
  border-top: 1px solid var(--border);
  overflow-x: auto;
  white-space: nowrap;
}
.hist {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.dot.ok {
  background: var(--pass);
}
.dot.warn {
  background: var(--warn);
}
.dot.err {
  background: var(--fail);
}
</style>
