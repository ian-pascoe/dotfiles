-- Resize mode HUD: pure UI bundle mounted in Tern's `overlay.modal` slot.
-- Claims hjkl/arrows (Shift for bigger steps), = (balance), and Esc/Enter/q
-- (exit) and forwards each action to window.luau.

local SHORTCUTS = {
	{ "h", "resize:left:3" },
	{ "left", "resize:left:3" },
	{ "j", "resize:down:3" },
	{ "down", "resize:down:3" },
	{ "k", "resize:up:3" },
	{ "up", "resize:up:3" },
	{ "l", "resize:right:3" },
	{ "right", "resize:right:3" },

	{ "shift+h", "resize:left:15" },
	{ "shift+left", "resize:left:15" },
	{ "shift+j", "resize:down:15" },
	{ "shift+down", "resize:down:15" },
	{ "shift+k", "resize:up:15" },
	{ "shift+up", "resize:up:15" },
	{ "shift+l", "resize:right:15" },
	{ "shift+right", "resize:right:15" },

	{ "=", "balance" },
	{ "shift+=", "balance" },

	{ "escape", "exit" },
	{ "enter", "exit" },
	{ "q", "exit" },
	{ "ctrl+c", "exit" },
}

local HINTS = {
	{ id = "move", keys = "h j k l", desc = "move border" },
	{ id = "step", keys = "⇧", desc = "further" },
	{ id = "bal", keys = "=", desc = "balance" },
	{ id = "done", keys = "esc", desc = "done" },
}

return {
	mount = function(ui)
		ui.el("hud", "", "div")
		ui.classes("hud", "rm-hud")
		ui.attr("hud", "tabindex", "0")
		ui.attr("hud", "role", "dialog")
		ui.attr("hud", "aria-label", "Resize mode")

		ui.el("title", "hud", "span")
		ui.classes("title", "rm-title")
		ui.text("title", "RESIZE")

		for _, h in ipairs(HINTS) do
			local group = "hint-" .. h.id
			local k = group .. "-k"
			local d = group .. "-d"
			ui.el(group, "hud", "span")
			ui.classes(group, "rm-hint")
			ui.el(k, group, "span")
			ui.classes(k, "rm-keys")
			ui.text(k, h.keys)
			ui.el(d, group, "span")
			ui.classes(d, "rm-desc")
			ui.text(d, h.desc)
		end

		for _, binding in ipairs(SHORTCUTS) do
			ui.shortcut("hud", binding[1], binding[2])
		end
		ui.bind("hud", "dismiss")
		ui.focus("hud")
		ui.after(16, function(u)
			u.focus("hud")
		end, "hud")
	end,

	event = function(ui, ev)
		if ev.ev == "shortcut" and ev.value ~= "" then
			ui.send("hud", "cmd", ev.value)
		elseif ev.ev == "dismiss" then
			ui.send("hud", "cmd", "exit")
		end
	end,
}
