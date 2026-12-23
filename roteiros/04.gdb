# modo: anexa
thread apply all bt
thread 2
frame function ex04_transfer::transfer
print *from
print *to
thread 3
frame function ex04_transfer::transfer
print *from
print *to
