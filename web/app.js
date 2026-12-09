// The page starts here. Each step of the flow is added as it is built.
const ask = document.querySelector('#ask');
const story = document.querySelector('#story');

function say(text) {
  story.innerHTML = '';
  const line = document.createElement('p');
  line.className = 'say';
  line.textContent = text;
  story.append(line);
}

ask.addEventListener('click', () => {
  ask.disabled = true;
  say('Asking the station where it is...');
});
