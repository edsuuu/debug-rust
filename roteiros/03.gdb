# modo: lanca
break std::panicking::rust_panic
run
bt
frame function ex03_report::render
print *section
