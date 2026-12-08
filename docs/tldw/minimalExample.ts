import TextGraph from 'text-graph'

const textGraph = new TextGraph([
  'The ',
  ['sky', 'dog', 'cat'],
  ' is ',
  ['blue', 'green', 'red'],
  '.',
])
const text = textGraph.generate()
console.log(text)
