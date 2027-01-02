local Config = require('sidekick.config')
local Common = require('config.sidekick_common')
local Mux = require('config.sidekick_mux')
local Procs = require('sidekick.cli.procs')
local Util = require('sidekick.util')

-- Agents running in Rex terminals. Rex reports each terminal's program
-- (`rex block call ... process`), so agents are found the way the tmux backend
-- finds them: walking that program's process tree with each tool's `is_proc`.

---@class sidekick.cli.muxer.Rex: sidekick.cli.Session
---@field rex_session_id string
---@field rex_block_id string
local M = {}
M.__index = M
M.external = true
M.priority = 50

local TERMINAL = 'com.superlogical.terminal'

---@return { session_id: string, block_id: string, session: string }[]
local function blocks()
  local ret = {}
  local list = Mux.exec_json({ 'rex', 'ls', '--json' })
  for _, session in ipairs(list and list.sessions or {}) do
    local ls = Mux.exec_json({ 'rex', 'block', 'ls', '-s', session.session_id, '--json' })
    for _, block in ipairs(ls and ls.blocks or {}) do
      if block.creator_name == TERMINAL then
        ret[#ret + 1] = { session_id = session.session_id, block_id = block.block_id, session = session.label }
      end
    end
  end
  return ret
end

---@param block { session_id: string, block_id: string }
---@param method string
---@param args? table
local function call(block, method, args)
  return { 'rex', 'block', 'call', '-s', block.session_id, '-b', block.block_id, method, args and vim.json.encode(args) or '{}' }
end

---@return { session_id: string, block_id: string }
function M:block()
  return { session_id = self.rex_session_id, block_id = self.rex_block_id }
end

function M:is_running()
  local program = Mux.programs({ [self.rex_block_id] = call(self:block(), 'process') })[self.rex_block_id]
  return program ~= nil and Mux.find_tool(self.tool, program.pid, Procs.new()) ~= nil
end

---@return sidekick.cli.session.State[]
function M.sessions()
  local list = blocks()
  local cmds = {}
  for _, block in ipairs(list) do
    cmds[block.block_id] = call(block, 'process')
  end
  local pids = Mux.programs(cmds)
  local procs = Procs.new()
  local tools = Config.tools()
  return Common.find_sessions(
    list,
    function(_, block)
      return pids[block.block_id]
    end,
    tools,
    procs,
    function(_, block, tool, program)
      return {
        id = 'rex:' .. block.block_id,
        cwd = program.cwd or vim.fn.getcwd(),
        tool = tool,
        rex_session_id = block.session_id,
        rex_block_id = block.block_id,
        mux_session = block.session,
        pids = Procs.pids(program.pid),
      }
    end
  )
end

---@return boolean
function M:bracketed_paste()
  local modes = Mux.exec_json(call(self:block(), 'modes'))
  for _, mode in ipairs(modes and modes.modes or {}) do
    if mode.name == 'bracketed_paste' then
      return mode.set == true
    end
  end
  return false
end

-- Bracketed paste when the program asks for it, so multi-line text doesn't
-- submit early.
function M:send(text)
  if self:bracketed_paste() then
    text = '\27[200~' .. text .. '\27[201~'
  end
  Util.exec(call(self:block(), 'write', { data = text }))
end

function M:submit()
  Util.exec({ 'rex', 'send-key', '-s', self.rex_session_id, '-b', self.rex_block_id, 'enter' })
end

function M:dump()
  local _, stdout = Util.exec({ 'rex', 'capture', '-s', self.rex_session_id, '-b', self.rex_block_id, '--format', 'vt', '--trim' })
  return Mux.tail(stdout)
end

return M
