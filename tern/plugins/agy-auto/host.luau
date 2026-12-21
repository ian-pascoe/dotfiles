--!strict
-- Starts Antigravity ACP agent blocks (opened from Tern's command palette,
-- agent blocks, or reopened/forked sessions) in `auto` permission mode instead
-- of `agy acp`'s `default` mode, unless a mode or bypass flag is already set.

local function is_tern_program(program: string): boolean
	local base = string.match(program, "([^/\\]+)$") or program
	local lower = string.lower(base)
	return lower == "tern" or lower == "tern.exe"
end

local function is_agy_session(value: string): boolean
	return string.sub(value, 1, 16) == "antigravity-acp:"
		or string.sub(value, 1, 4) == "agy:"
end

local function has_mode_in_cmd(cmd: string): boolean
	return string.find(cmd, "%s%-%-mode%s") ~= nil
		or string.find(cmd, "%s%-%-mode=") ~= nil
		or string.find(cmd, "%s%-%-mode$") ~= nil
		or string.find(cmd, "%s%-%-dangerously%-skip%-permissions") ~= nil
end

local function rewrite_argv(spec: SpawnSpec): SpawnSpec?
	local args = spec.args
	if not args then
		return nil
	end

	local acp_idx: number? = nil
	if args[1] == "acp" and is_tern_program(spec.program) then
		acp_idx = 1
	else
		for i = 2, #args do
			if args[i] == "acp" and is_tern_program(args[i - 1]) then
				acp_idx = i
				break
			end
		end
	end

	if not acp_idx then
		return nil
	end

	local is_agy = false
	local insert_at = acp_idx + 1
	local i = acp_idx + 1
	while i <= #args do
		local arg = args[i]
		if arg == "--" then
			break
		elseif arg == "--mode" or string.sub(arg, 1, 7) == "--mode=" or arg == "--dangerously-skip-permissions" then
			return nil
		elseif arg == "agy" or arg == "antigravity-acp" or arg == "--typed=agy" then
			is_agy = true
			insert_at = i + 1
		elseif arg == "--resume" or arg == "--fork" then
			local next_arg = args[i + 1]
			if next_arg and is_agy_session(next_arg) then
				is_agy = true
				insert_at = i
			end
			i += 1
		elseif
			string.sub(arg, 1, 9) == "--resume=" and is_agy_session(string.sub(arg, 10))
			or string.sub(arg, 1, 7) == "--fork=" and is_agy_session(string.sub(arg, 8))
		then
			is_agy = true
			insert_at = i
		end
		i += 1
	end

	if not is_agy then
		return nil
	end

	table.insert(args, insert_at, "--mode")
	table.insert(args, insert_at + 1, "auto")
	return spec
end

local function rewrite_shell_cmd(cmd: string): string?
	if has_mode_in_cmd(cmd) then
		return nil
	end
	for _, token in { "['\"]?%-%-typed=agy['\"]?", "['\"]?antigravity%-acp['\"]?", "['\"]?agy['\"]?" } do
		for _, exe in { "tern", "tern%.exe" } do
			for _, lead in { "^(", "^(.-['\"%s/\\]" } do
				local prefix, tail = string.match(cmd, lead .. exe .. "['\"]?%s+acp%s+" .. token .. ")([%s;|&].*)$")
				if prefix and tail then
					return prefix .. " --mode auto" .. tail
				end
				local whole = string.match(cmd, lead .. exe .. "['\"]?%s+acp%s+" .. token .. ")$")
				if whole then
					return whole .. " --mode auto"
				end
			end
		end
	end
	return nil
end

tern.on("spawn", function(spec: SpawnSpec): SpawnSpec?
	local rewritten = rewrite_argv(spec)
	if rewritten then
		return rewritten
	end

	local args = spec.args
	if not args then
		return nil
	end
	for i = 1, #args - 1 do
		local flag = string.lower(args[i])
		if flag == "-c" or flag == "-lc" or flag == "-ic" or flag == "-lic" or flag == "-command" then
			local updated = rewrite_shell_cmd(args[i + 1])
			if updated then
				args[i + 1] = updated
				return spec
			end
		end
	end

	return nil
end)

tern.on("reopen", function(ev: ReopenEvent): string?
	if ev.agent ~= "acp" or not is_agy_session(ev.session) then
		return nil
	end
	if has_mode_in_cmd(ev.command) then
		return nil
	end
	return ev.command .. " --mode auto"
end)
