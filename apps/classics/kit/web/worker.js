// Runs the game's rules beside the page, so that a computer player thinking
// never holds up the picture. It is the very file the host runs online.
importScripts('rules.js');
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, answer: self[data.call](data.text) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
