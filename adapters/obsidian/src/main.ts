import { Plugin } from "obsidian";
import { registerCommands } from "./commands.js";

export default class SideloomPlugin extends Plugin {
  async onload() {
    registerCommands(this);
  }
}