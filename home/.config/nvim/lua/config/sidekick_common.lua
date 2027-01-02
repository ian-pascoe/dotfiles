-- Shared tool-discovery and session-building for the sidekick session backends
-- whose panes report a process tree.

local Mux = require('config.sidekick_mux')

local M = {}

--- Build session states for entries whose program runs a known tool.
---@generic T
---@param entries T[]
---@param program_of fun(entry: T): { pid: integer, cwd?: string, report?: table }?
---@param tools table<string, sidekick.cli.Tool>
---@param procs sidekick.cli.Procs
---@param build fun(entry: T, tool: sidekick.cli.Tool, program: { pid: integer, cwd?: string, report?: table }): sidekick.cli.session.State
---@return sidekick.cli.session.State[]
function M.find_sessions(entries, program_of, tools, procs, build)
  local sessions = {} ---@type sidekick.cli.session.State[]
  for _, entry in ipairs(entries) do
    local program = program_of(entry)
    if program then
      for _, tool in pairs(tools) do
        if Mux.find_tool(tool, program.pid, procs) then
          sessions[#sessions + 1] = build(entry, tool, program)
          break
        end
      end
    end
  end
  return sessions
end

return M
