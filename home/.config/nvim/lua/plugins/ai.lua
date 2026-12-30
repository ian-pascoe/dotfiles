-- OpenCode Go direct inference endpoint using the active OpenCode CLI credential
-- (`opencode auth export opencode`, or `OPENCODE_API_KEY` if set).
local opencode_go_api_url = 'https://opencode.ai/inference/go/openai/v1'
local opencode_session_id = string.format('minuet-%d-%d', vim.fn.getpid(), os.time())
local opencode_token = { value = nil, refresh_at = 0 }

--- Read the active OpenCode credential token and expiry (unix seconds) from `opencode auth export`.
---@return string?, number?
local function read_opencode_token()
  if vim.fn.executable('opencode') ~= 1 then
    return nil
  end
  local result = vim.system({ 'opencode', 'auth', 'export', 'opencode' }, { text = true }):wait()
  if result.code ~= 0 then
    return nil
  end
  local ok, creds = pcall(vim.json.decode, result.stdout or '')
  if not ok or type(creds) ~= 'table' then
    return nil
  end
  local selected
  for _, cred in ipairs(creds) do
    if type(cred) == 'table' and cred.integrationID == 'opencode' then
      selected = cred
      if cred.active then
        break
      end
    end
  end
  local value = selected and selected.value
  if type(value) ~= 'table' then
    return nil
  end
  local token = value.type == 'oauth' and value.access or value.key
  if type(token) ~= 'string' or token == '' then
    return nil
  end
  local exp = tonumber(value.expires)
  if exp then
    -- OpenCode stores OAuth expiry in milliseconds.
    exp = exp > 1e12 and math.floor(exp / 1000) or exp
  end
  return token, exp
end

local function opencode_key()
  local env_key = vim.env.OPENCODE_API_KEY
  if type(env_key) == 'string' and env_key ~= '' then
    return env_key
  end
  local now = os.time()
  if now < opencode_token.refresh_at then
    return opencode_token.value or ''
  end
  local token, exp = read_opencode_token()
  if not token then
    opencode_token = { value = nil, refresh_at = now + 60 }
    vim.notify_once('minuet: no OpenCode Go credential found; run `opencode auth login` or set OPENCODE_API_KEY', vim.log.levels.WARN)
    return ''
  end
  opencode_token = { value = token, refresh_at = exp and math.max(exp - 60, now + 60) or math.huge }
  return token
end

return {
  {
    'folke/sidekick.nvim',
    ---@module "sidekick"
    ---@type sidekick.Config
    opts = {
      nes = {
        enabled = false,
      },
      copilot = {
        status = {
          enabled = false,
        },
      },
      cli = {
        tools = {
          agy = {
            cmd = { 'agy' },
            is_proc = '\\<agy\\>',
            resume = { '--resume' },
            continue = { '--continue' },
            url = 'https://antigravity.google/',
            native_scroll = false,
          },
          omp = {
            cmd = { 'omp' },
            is_proc = '\\<omp\\>',
            resume = { '--resume' },
            continue = { '--continue' },
            url = 'https://omp.sh/',
            native_scroll = false,
          },
        },
      },
    },
    config = function(_, opts)
      require('sidekick').setup(opts)
      if vim.env.HERDR_ENV == '1' and vim.fn.executable('herdr') == 1 then
        require('sidekick.cli.session').register('herdr', require('config.sidekick_herdr'))
      elseif vim.env.TERN_PANE and not vim.env.TMUX and vim.fn.executable('tern') == 1 then
        require('sidekick.cli.session').register('tern', require('config.sidekick_tern'))
      elseif vim.env.REX_BLOCK and not vim.env.TMUX and vim.fn.executable('rex') == 1 then
        require('sidekick.cli.session').register('rex', require('config.sidekick_rex'))
      elseif vim.env.HC_TERMINAL_ID and not vim.env.TMUX and vim.fn.executable('hc') == 1 then
        require('sidekick.cli.session').register('herdr_app', require('config.sidekick_herdr_app'))
      end
    end,
  },
  {
    'milanglacier/minuet-ai.nvim',
    opts = {
      provider = 'openai_compatible',
      request_timeout = 30,
      n_completions = 3,
      throttle = 1500, -- Increase to reduce costs and avoid rate limits
      debounce = 600, -- Increase to reduce costs and avoid rate limits
      provider_options = {
        openai_compatible = {
          api_key = opencode_key,
          end_point = opencode_go_api_url .. '/chat/completions',
          model = 'deepseek-v4.1-flash',
          name = 'opencode-go',
          stream = false,
          transform = {
            function(args)
              args.headers['User-Agent'] = 'minuet-ai.nvim/1.0'
              args.headers['x-opencode-session'] = opencode_session_id
              return args
            end,
          },
          optional = {
            max_tokens = 56,
            reasoning_effort = 'none',
          },
        },
      },
    },
  },
  {
    'saghen/blink.cmp',
    optional = true,
    opts = {
      sources = {
        default = { 'minuet' },
        providers = {
          minuet = {
            name = 'minuet',
            module = 'minuet.blink',
            async = true,
            score_offset = 100,
          },
        },
      },
      completion = { trigger = { prefetch_on_insert = false } },
    },
  },
  {
    'nvim-lualine/lualine.nvim',
    optional = true,
    event = 'VeryLazy',
    opts = function(_, opts)
      table.insert(opts.sections.lualine_x, 2, {
        require('minuet.lualine'),
        icon = '󰚩',
      })
    end,
  },
}
