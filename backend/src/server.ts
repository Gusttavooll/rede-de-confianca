// Servidor da API no seu computador (npm run dev:backend) ou em qualquer hospedagem com processo contínuo.
import { montarApp } from './montar.js';

const { app, config } = montarApp();

app.listen(config.PORT, () => {
  console.log(`API ouvindo em http://localhost:${config.PORT}`);
});
