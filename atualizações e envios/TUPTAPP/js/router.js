import { store } from './store.js';

class Router {
  constructor() {
    this.current = 'public-area';
    this.history = [];
    this.onRender = null;
  }

  init(onRender) {
    this.onRender = onRender;
    const user = store.state.user;
    if (user) {
      this.current = user.perfil === 'admin' ? 'admin-dashboard' : 'medium-home';
    } else {
      this.current = 'public-area';
    }
    this.render();
  }

  navigate(route, { resetHistory = false } = {}) {
    if (route === this.current) return;
    if (resetHistory) {
      this.history = [];
    } else {
      this.history.push(this.current);
    }
    this.current = route;
    this.render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  back() {
    if (this.history.length > 0) {
      this.current = this.history.pop();
    } else {
      const user = store.state.user;
      this.current = user ? (user.perfil === 'admin' ? 'admin-dashboard' : 'medium-home') : 'public-area';
    }
    this.render();
  }

  render() {
    if (typeof this.onRender === 'function') {
      this.onRender(this.current);
    }
  }
}

export const router = new Router();
