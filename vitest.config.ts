import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    projects: ["./home/.pi/agent", "./themes", "./home/.local/bin", "./scripts"],
  },
});
