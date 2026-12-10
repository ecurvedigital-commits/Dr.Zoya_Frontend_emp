import { defineConfig } from "vite";
import react from "@vitejs/plugin-react"; // agar React use kar rahe hain
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/erp/" : "/",
  plugins: [react(), tailwindcss()],
}));
