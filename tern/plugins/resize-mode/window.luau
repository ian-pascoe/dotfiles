-- Interactive pane resize mode for Tern, matching Rex (`dot_config/rex/init.lua`)
-- and Herdr App (`dot_config/herdr-app/mods/resize-mode`):
--   prefix+r (or prefix+ctrl+arrows) opens the HUD overlay;
--   h/j/k/l or arrows move the focused pane's border (Shift for larger steps);
--   = equalizes the tab's splits;
--   Esc, Enter, q, or prefix+r again leaves and restores focus.

local MOUNT_ID = "resize-mode"

local active: { pane: number, tab: number }? = nil

local function count_leaves(node): number
	if not node then
		return 0
	end
	if node.pane then
		return 1
	end
	return count_leaves(node[1]) + count_leaves(node[2])
end

local function tiled_target(cx, focused): (number?, number?)
	local tab = focused.tab or cx.session:tab_of(focused.pane)
	if not tab then
		return nil, nil
	end
	if not focused.floating then
		return focused.pane, tab
	end
	local layout = cx.session:layout(tab)
	if not layout then
		return nil, tab
	end
	for _, fl in ipairs(layout.floats or {}) do
		if fl.pane == focused.pane and fl.over then
			return fl.over, tab
		end
	end
	return nil, tab
end

local function leave(cx)
	local current = active
	active = nil
	tern.ui.unmount(MOUNT_ID)
	if current and cx and cx.session:pane(current.pane) then
		cx.layout:focus(current.pane)
	end
end

tern.command({
	id = "enter",
	title = "Resize mode",
	group = "Panes",
	run = function(cx)
		if active then
			leave(cx)
			return
		end
		local focused = cx.session:pane("@focused")
		if not focused then
			return
		end
		local target, tab = tiled_target(cx, focused)
		if not target or not tab then
			cx:toast("info", "Resize mode", "Focus a tiled pane to resize")
			return
		end
		local layout = cx.session:layout(tab)
		if not layout or count_leaves(layout.root) < 2 then
			cx:toast("info", "Resize mode", "No split to resize in this tab")
			return
		end

		active = { pane = target, tab = tab }
		tern.ui.mount(MOUNT_ID, {
			slot = "overlay.modal",
			model = {},
			event = function(ev, cx2)
				local current = active
				if not current or not cx2 or ev.ev ~= "cmd" then
					return
				end
				local val = tostring(ev.value or "")
				if val == "exit" then
					leave(cx2)
				elseif val == "balance" then
					cx2.layout:even(current.tab)
				else
					local dir, cells = string.match(val, "^resize:(%a+):(%d+)$")
					local n = cells and tonumber(cells)
					if dir and n then
						cx2.layout:resize(current.pane, dir :: any, n)
					end
				end
			end,
			closed = function(reason, err, cx2)
				local current = active
				active = nil
				if reason == "failed" and err and cx2 then
					cx2:toast("error", "Resize mode", err)
				end
				if current and cx2 and cx2.session:pane(current.pane) then
					cx2.layout:focus(current.pane)
				end
			end,
		})
	end,
})

tern.on("pane_closed", function(ev)
	if active and ev and ev.pane == active.pane then
		active = nil
		tern.ui.unmount(MOUNT_ID)
	end
end)

tern.on("tab_closed", function(ev)
	if active and ev and ev.tab == active.tab then
		active = nil
		tern.ui.unmount(MOUNT_ID)
	end
end)
