# modo: lanca
break ex02_stock.rs:47
condition 1 movement.id == 251
run
print balance
condition 1 movement.quantity == 16
continue
print movement
continue
print movement
continue
print movement
watch -l balance
continue
