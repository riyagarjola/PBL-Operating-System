export function getProcesses() {
    return JSON.parse(localStorage.getItem('processes') || '[]');
}

export function saveProcesses(processes) {
    localStorage.setItem('processes', JSON.stringify(processes));
}

export function addProcess(process) {
    let processes = getProcesses();
    process.pid = processes.length > 0 ? Math.max(...processes.map(p => p.pid)) + 1 : 0;
    processes.push(process);
    saveProcesses(processes);
    return process.pid;
}

export function getProcessByPid(pid) {
    return getProcesses().find(p => p.pid === pid);
}

export function updateProcess(updatedProcess) {
    let processes = getProcesses();
    const index = processes.findIndex(p => p.pid === updatedProcess.pid);
    if (index !== -1) {
        processes[index] = updatedProcess;
        saveProcesses(processes);
    }
}

export function deleteProcess(pid) {
    let processes = getProcesses();
    processes = processes.filter(p => p.pid !== pid);
    saveProcesses(processes);
}