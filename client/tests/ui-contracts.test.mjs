import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("workspace dashboard keeps its live API and realtime contracts", () => {
  const source = read("src/views/Workspace.jsx");
  for (const pathName of [
    "/api/workspaces/${workspaceId}",
    "/api/workspaces/${workspaceId}/dashboard",
    "/api/workspaces/${workspaceId}/channels",
    "/api/workspaces/${workspaceId}/projects",
    "/api/workspaces/${workspaceId}/activity",
  ]) assert.match(source, new RegExp(pathName.replace(/[{}$]/g, "\\$&")));
  for (const event of ["task:updated", "project:created", "project:updated", "project:deleted", "activity:new"]) {
    assert.match(source, new RegExp(event.replace(":", "\\:")));
  }
});

test("project board preserves task, planning, activity and realtime endpoints", () => {
  const source = read("src/views/Board.jsx");
  for (const pathName of [
    "/api/projects/${projectId}",
    "/api/projects/${projectId}/tasks",
    "/api/projects/${projectId}/tasks/reorder",
    "/api/projects/${projectId}/activity",
    "/api/projects/${projectId}/sprints",
    "/api/projects/${projectId}/milestones",
    "/api/projects/${projectId}/workflow",
  ]) assert.match(source, new RegExp(pathName.replace(/[{}$]/g, "\\$&")));
  for (const event of ["task:updated", "project:updated", "project:deleted", "activity:new", "sprint:updated", "milestone:updated"]) {
    assert.match(source, new RegExp(event.replace(":", "\\:")));
  }
  assert.match(source, /ProjectKanban/);
  assert.match(source, /TaskDrawer/);
});

test("task drawer keeps CRUD, comments and checklist behavior", () => {
  const source = read("src/components/TaskDrawer.jsx");
  for (const pathName of [
    "/api/projects/${projectId}/tasks/${task._id}",
    "/api/projects/${projectId}/tasks/${task._id}/comments",
    "/api/projects/${projectId}/tasks/${task._id}/comments/${id}",
  ]) assert.match(source, new RegExp(pathName.replace(/[{}$]/g, "\\$&")));
  for (const field of ["checklist", "dependencies", "assignees", "labels", "progress", "sprintId"]) assert.match(source, new RegExp(field));
  assert.match(source, /role="dialog"/);
});

test("chat preserves uploads, channel history and socket updates", () => {
  const source = read("src/views/Chat.jsx");
  assert.match(source, /new FormData\(\)/);
  assert.match(source, /form\.append\("files", f\)/);
  for (const pathName of [
    "/api/channels/${channelId}/messages",
    "/api/channels/${channelId}/messages?before=",
    "/api/workspaces/${workspaceId}/channels",
  ]) assert.match(source, new RegExp(pathName.replace(/[{}$?]/g, "\\$&")));
  for (const event of ["channel:join", "chat:message", "chat:typing", "chat:message-updated", "chat:message-deleted"]) {
    assert.match(source, new RegExp(event.replace(":", "\\:")));
  }
});

test("shared presentation keeps contained board, table, drawer and chat scrolling", () => {
  const css = read("src/index.css");
  for (const selector of [".kanban", ".table-wrap", ".drawer", ".messages", ".gantt-scroll"]) assert.match(css, new RegExp(`\\${selector}`));
  assert.match(css, /overscroll-behavior/);
  assert.match(css, /--sidebar-w: 248px/);
  assert.match(css, /--header-h: 64px/);
});

