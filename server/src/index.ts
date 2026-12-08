import { createApp } from './app.ts';
import { config } from './config.ts';

createApp().http.listen(config.port, config.host, () => console.log(`Server on http://${config.host}:${config.port}`));
