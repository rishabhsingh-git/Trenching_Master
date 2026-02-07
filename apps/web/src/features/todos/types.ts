export type Todo = {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  createdAt: string;
};

export type TodoInput = {
  title: string;
  description?: string;
  completed?: boolean;
};

