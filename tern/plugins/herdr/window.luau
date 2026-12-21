-- Multiplexer compat (Rex / Herdr App parity): the actions Tern has no
-- built-in for, as palette commands `plugin.herdr.<id>`. settings.json
-- `keybinds` gives them the shared keys (managed by chezmoi's
-- modify_settings.json); nothing is bound here because preset chords win over
-- plugin binds.

-- Vim-aware pane navigation (matching dot_config/rex/init.lua and
-- .chezmoitemplates/herdr-app-action.js). A Vim in the focused pane gets the
-- Ctrl chord and moves between its own splits; at an edge it calls `tern focus`
-- itself (dot_config/nvim/lua/plugins/util.lua). Nested multiplexers and
-- short-lived TUIs that move their selection with Ctrl+h/j/k/l get it too.
-- Any other program: Tern moves pane focus.

local PASSTHROUGH = {
	herdr = true,
	tmux = true,
	zellij = true,
	fzf = true,
	lazygit = true,
}

-- vim-tmux-navigator's matcher: ^g?(view|l?n?vim?x?)(diff)?$
local function wants_nav_keys(program: string?): boolean
	if not program then
		return false
	end
	local name = string.lower(string.match(program, "[^/\\]+$") or program)
	name = (string.gsub(name, "%.exe$", ""))
	if PASSTHROUGH[name] then
		return true
	end
	name = (string.gsub(name, "diff$", ""))
	return string.match(name, "^g?view$") ~= nil or string.match(name, "^g?l?n?vim?x?$") ~= nil
end

local CHORDS = {
	left = "\x08", -- Ctrl+H
	down = "\x0a", -- Ctrl+J
	up = "\x0b", -- Ctrl+K
	right = "\x0c", -- Ctrl+L
}

for _, dir in ipairs({ "left", "down", "up", "right" }) do
	tern.command({
		id = "navigate_" .. dir,
		title = "Navigate " .. dir .. " (vim-aware)",
		group = "herdr",
		run = function(cx)
			local pane = cx.session:pane("@focused")
			if not pane or not wants_nav_keys(pane.program) then
				cx:action("focus_pane:" .. dir)
			else
				pcall(cx.run, cx, pane.pane, CHORDS[dir])
			end
		end,
	})
end

-- Workspaces are Tern sessions on the current host, in list order.

local function local_sessions(cx)
	local current = cx.sessions:current()
	local list = {}
	for _, session in ipairs(cx.sessions:list()) do
		if session.host == current.host then
			table.insert(list, session)
		end
	end
	return list, current
end

local function step_session(delta: number)
	return function(cx)
		local list, current = local_sessions(cx)
		if #list < 2 then
			return
		end
		for i, session in ipairs(list) do
			if session.id == current.id then
				cx.sessions:switch(list[(i - 1 + delta) % #list + 1].id)
				return
			end
		end
	end
end

tern.command({ id = "next_session", title = "Next session", group = "herdr", run = step_session(1) })
tern.command({ id = "previous_session", title = "Previous session", group = "herdr", run = step_session(-1) })

for n = 1, 9 do
	tern.command({
		id = "goto_session_" .. n,
		title = "Go to session " .. n,
		group = "herdr",
		run = function(cx)
			local list = local_sessions(cx)
			if list[n] then
				cx.sessions:switch(list[n].id)
			end
		end,
	})
end

-- Toggleable floating browser per tab (prefix+w), matching Rex and Herdr App's
-- persistent browser overlay while using Tern's native browser block. Hiding it
-- parks the block so its pages stay alive; toggling again floats it back large
-- over the active pane; closing it (prefix+x / ⌘W) ends it.

local browsers: { [number]: { pane: number, owner: number? } } = {}
local opening: { [number]: boolean } = {}

local function first_leaf(node): number?
	if not node then
		return nil
	end
	if node.pane then
		return node.pane
	end
	return first_leaf(node[1]) or first_leaf(node[2])
end

-- A non-floating tiled pane in `tab` to float over or return focus to.
local function tiled_owner(cx, tab: number, preferred: number?): number?
	if preferred then
		local info = cx.session:pane(preferred)
		if info and info.tab == tab and not info.floating and not info.parked then
			return info.pane
		end
	end
	local layout = cx.session:layout(tab)
	if not layout then
		return nil
	end
	if preferred then
		for _, fl in ipairs(layout.floats or {}) do
			if fl.pane == preferred and fl.over then
				return fl.over
			end
		end
	end
	return first_leaf(layout.root)
end

-- Returns the tab key if `pane_id` is one of this window's tracked browsers.
local function browser_tab_of(pane_id: number): number?
	for tab, entry in pairs(browsers) do
		if entry.pane == pane_id then
			return tab
		end
	end
	return nil
end

tern.command({
	id = "browser",
	title = "Toggle floating browser",
	group = "herdr",
	run = function(cx)
		local focused = cx.session:pane("@focused")
		if not focused then
			return
		end
		local tab = browser_tab_of(focused.pane) or focused.tab or cx.session:tab_of(focused.pane)
		if not tab then
			return
		end

		local entry = browsers[tab]
		local bpane = entry and cx.session:pane(entry.pane)
		if entry and not bpane then
			browsers[tab] = nil
			entry = nil
		end

		-- Visible and focused: hide by parking so pages stay alive.
		if bpane and not bpane.parked and bpane.focused then
			local refocus = tiled_owner(cx, tab, entry.owner)
			cx.layout:park(bpane.pane)
			if refocus then
				cx.layout:focus(refocus)
			end
			return
		end

		-- Parked (hidden): float back over the current tiled pane.
		if bpane and bpane.parked then
			local owner = tiled_owner(cx, tab, focused.pane)
			if owner then
				entry.owner = owner
				cx.layout:float(bpane.pane, owner, "br", { focus = true, size = { 0.9, 0.9 } })
			else
				cx.layout:unpark(bpane.pane, { focus = true })
			end
			return
		end

		-- Visible in this tab (or elsewhere) but unfocused: bring focus to it.
		if bpane then
			local owner = tiled_owner(cx, tab, focused.pane)
			if owner then
				entry.owner = owner
			end
			cx.layout:focus(bpane.pane)
			return
		end

		if opening[tab] then
			return
		end
		local owner = tiled_owner(cx, tab, focused.pane) or focused.pane
		opening[tab] = true
		-- profile = tern.json.null uses the user's shared browser store instead of the agent profile.
		cx.browser
			:call({
				op = "open",
				owner = owner,
				corner = "br",
				profile = tern.json.null,
				show = true,
			})
			:next(function(res, err, cx2)
				opening[tab] = nil
				if not cx2 then
					return
				end
				if err or not res or res.error then
					local msg = err or (res and res.error and res.error.message) or "couldn't open browser"
					cx2:toast("error", "Browser", tostring(msg))
					return
				end
				local block = res.ok and tonumber(res.ok.block)
				if not block then
					return
				end
				browsers[tab] = { pane = block, owner = owner }
				-- Hand the block back to the user so it is not marked script-driven.
				cx2.browser:call({ op = "release", block = block })
				cx2.layout:float(block, owner, "br", { focus = true, size = { 0.9, 0.9 } })
				cx2:command("focus_address")
			end)
	end,
})

tern.on("pane_closed", function(ev)
	local id = ev and ev.pane
	if not id then
		return
	end
	local tab = browser_tab_of(id)
	if tab then
		browsers[tab] = nil
	end
end)

tern.on("tab_closed", function(ev)
	local tab = ev and ev.tab
	if tab then
		browsers[tab] = nil
		opening[tab] = nil
	end
end)
