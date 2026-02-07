import { get, patch, post, remove } from "@/services/api";
import { Todo, TodoInput } from "@/features/todos/types";

export function fetchTodos() {
  return get<Todo[]>("/todos");
}

export function createTodo(input: TodoInput) {
  return post<Todo, TodoInput>("/todos", input);
}

export function updateTodo(id: string, input: Partial<TodoInput>) {
  return patch<Todo, Partial<TodoInput>>(`/todos/${id}`, input);
}

export function deleteTodo(id: string) {
  return remove<void>(`/todos/${id}`);
}

