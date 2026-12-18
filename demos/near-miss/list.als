sig Node { next: lone Node }
one sig Head extends Node {}

pred list {
  Node = Head.*next
  all n: Node | lone next.n
  all n: Node | n not in n.^next
  all n: Node | some n.next
}

run list for exactly 4 Node
