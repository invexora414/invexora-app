const fs = require('fs');

const publicIndex = path.join(__dirname, 'public', 'index.html');
const rootIndex = path.join(__dirname, 'index.html');
const indexFile = fs.existsSync(publicIndex) ? publicIndex : rootIndex;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

app.get('*', (_req, res) => {
  res.sendFile(indexFile);
});
